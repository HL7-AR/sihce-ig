<?php
// Crea (o recrea con --reemplazar) el curso SIHCE en Moodle a partir de contenido/curso.json.
// Se corre como Cloud Run Job con la misma imagen:  php /opt/curso/crear_curso.php [--reemplazar] [--backup]
//   --backup  además exporta el curso como respaldo .mbz en moodledata/exportar/

define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->libdir . '/testing/generator/lib.php');
require_once($CFG->libdir . '/questionlib.php');
require_once($CFG->dirroot . '/question/format.php');
require_once($CFG->dirroot . '/question/format/xml/format.php');
require_once($CFG->dirroot . '/mod/quiz/locallib.php');
require_once($CFG->dirroot . '/backup/util/includes/backup_includes.php');

[$options] = cli_get_params(['reemplazar' => false, 'backup' => false, 'help' => false], ['h' => 'help']);
if ($options['help']) {
    echo "php crear_curso.php [--reemplazar] [--backup]\n";
    exit(0);
}

$dir = __DIR__ . '/contenido';
$spec = json_decode(file_get_contents("$dir/curso.json"), false, 512, JSON_THROW_ON_ERROR);
$admin = get_admin();
\core\session\manager::set_user($admin);
$gen = new testing_data_generator();

// ------------------------------------------------------------------ curso
if ($old = $DB->get_record('course', ['shortname' => $spec->shortname])) {
    if (!$options['reemplazar']) {
        cli_error("El curso {$spec->shortname} ya existe (id {$old->id}). Usá --reemplazar para recrearlo.");
    }
    cli_writeln("Borrando el curso existente {$old->id}…");
    delete_course($old, false);
    fix_course_sortorder();
}

$course = create_course((object) [
    'category' => core_course_category::get_default()->id,
    'shortname' => $spec->shortname,
    'fullname' => $spec->fullname,
    'summary' => $spec->resumen,
    'summaryformat' => FORMAT_HTML,
    'format' => 'topics',
    'numsections' => count($spec->secciones),
    'lang' => 'es',
    'showgrades' => 1,
    'enablecompletion' => 1,
    'newsitems' => 0,
]);
cli_writeln("Curso creado: id {$course->id}");

/** Sube un archivo al área de borradores del admin y devuelve el itemid. */
function draft_file(string $path, string $filename): int {
    global $USER;
    $itemid = file_get_unused_draft_itemid();
    get_file_storage()->create_file_from_pathname([
        'contextid' => context_user::instance($USER->id)->id,
        'component' => 'user', 'filearea' => 'draft', 'itemid' => $itemid,
        'filepath' => '/', 'filename' => $filename,
    ], $path);
    return $itemid;
}

/** Importa preguntas Moodle XML en el banco del curso y devuelve sus ids. */
function import_questions(stdClass $course, string $file): array {
    $context = context_course::instance($course->id);
    $category = question_make_default_categories([$context]);
    $format = new qformat_xml();
    $format->setCategory($category);
    $format->setContexts([$context]);
    $format->setCourse($course);
    $format->setFilename($file);
    $format->setRealfilename(basename($file));
    $format->setMatchgrades('error');
    $format->setCatfromfile(true);
    $format->setContextfromfile(false);
    $format->setStoponerror(true);
    ob_start();
    $ok = $format->importpreprocess() && $format->importprocess() && $format->importpostprocess();
    ob_end_clean();
    if (!$ok) {
        throw new moodle_exception('importerror', 'question', '', basename($file));
    }
    return $format->questionids;
}

function add_activity(testing_data_generator $gen, stdClass $course, int $section, stdClass $a, string $dir, $aprobacion): void {
    $base = ['course' => $course->id, 'section' => $section, 'name' => $a->nombre, 'visible' => 1];
    switch ($a->tipo) {
        case 'page':
            $gen->create_module('page', $base + [
                'content' => $a->html, 'contentformat' => FORMAT_HTML,
                'printintro' => 0, 'printlastmodified' => 0, 'printheading' => 1,
                'completion' => COMPLETION_TRACKING_AUTOMATIC, 'completionview' => 1,
            ]);
            break;
        case 'url':
            $gen->create_module('url', $base + ['externalurl' => $a->url, 'display' => RESOURCELIB_DISPLAY_NEW]);
            break;
        case 'resource':
            $gen->create_module('resource', $base + [
                'files' => draft_file("$dir/{$a->archivo}", $a->nombrearchivo),
                'display' => RESOURCELIB_DISPLAY_DOWNLOAD, 'showsize' => 1, 'showtype' => 1,
                'completion' => COMPLETION_TRACKING_AUTOMATIC, 'completionview' => 1,
            ]);
            break;
        case 'quiz':
            $quiz = $gen->create_module('quiz', $base + [
                'intro' => '<p>10 preguntas sobre la jornada. Se aprueba con 70 %; intentos ilimitados. Al enviar ves la devolución de cada respuesta.</p>',
                'grade' => 10, 'gradepass' => $aprobacion, 'attempts' => 0, 'grademethod' => QUIZ_GRADEHIGHEST,
                'questionsperpage' => 0, 'shuffleanswers' => 1, 'preferredbehaviour' => 'deferredfeedback',
                'completion' => COMPLETION_TRACKING_AUTOMATIC, 'completionusegrade' => 1, 'completionpassgrade' => 1,
            ]);
            $ids = import_questions($course, "$dir/{$a->xml}");
            foreach ($ids as $qid) {
                quiz_add_quiz_question($qid, $quiz, 0);
            }
            \mod_quiz\quiz_settings::create($quiz->id)->get_grade_calculator()->recompute_quiz_sumgrades();
            cli_writeln("  quiz «{$a->nombre}»: " . count($ids) . ' preguntas');
            break;
        default:
            throw new coding_exception("Tipo de actividad desconocido: {$a->tipo}");
    }
}

// ------------------------------------------------------------------ secciones y actividades
foreach ($spec->general as $a) {
    add_activity($gen, $course, 0, $a, $dir, $spec->aprobacion);
}
foreach ($spec->secciones as $i => $sec) {
    $num = $i + 1;
    $section = $DB->get_record('course_sections', ['course' => $course->id, 'section' => $num], '*', MUST_EXIST);
    course_update_section($course, $section, ['name' => $sec->nombre, 'summary' => $sec->resumen, 'summaryformat' => FORMAT_HTML]);
    cli_writeln("Sección $num: {$sec->nombre}");
    foreach ($sec->actividades as $a) {
        add_activity($gen, $course, $num, $a, $dir, $spec->aprobacion);
    }
}
rebuild_course_cache($course->id, true);
cli_writeln("OK curso {$course->id}: " . $CFG->wwwroot . "/course/view.php?id={$course->id}");

// ------------------------------------------------------------------ respaldo .mbz
if ($options['backup']) {
    $bc = new backup_controller(backup::TYPE_1COURSE, $course->id, backup::FORMAT_MOODLE,
        backup::INTERACTIVE_NO, backup::MODE_GENERAL, $admin->id);
    foreach (['users' => 0, 'anonymize' => 0, 'role_assignments' => 0, 'activities' => 1, 'blocks' => 1,
              'filters' => 1, 'comments' => 0, 'logs' => 0, 'grade_histories' => 0, 'questionbank' => 1] as $name => $value) {
        if ($bc->get_plan()->setting_exists($name)) {
            $bc->get_plan()->get_setting($name)->set_value($value);
        }
    }
    $bc->execute_plan();
    $file = $bc->get_results()['backup_destination'];
    $outdir = $CFG->dataroot . '/exportar';
    check_dir_exists($outdir);
    $out = "$outdir/{$spec->shortname}.mbz";
    $file->copy_content_to($out);
    $bc->destroy();
    cli_writeln("Respaldo: $out (" . round(filesize($out) / 1048576, 1) . ' MB)');
}
