<?php  // Configuración de Moodle para Cloud Run: todo viene de variables de entorno.
unset($CFG);
global $CFG;
$CFG = new stdClass();

$CFG->dbtype    = 'pgsql';
$CFG->dblibrary = 'native';
$CFG->dbhost    = 'localhost';               // con dbsocket: conexión por el socket de Cloud SQL
$CFG->dbname    = getenv('DB_NAME') ?: 'moodle';
$CFG->dbuser    = getenv('DB_USER') ?: 'moodle';
$CFG->dbpass    = getenv('DB_PASS') ?: '';
$CFG->prefix    = 'mdl_';
$CFG->dboptions = ['dbpersist' => 0, 'dbport' => '', 'dbsocket' => getenv('DB_SOCKET') ?: ''];

$CFG->wwwroot   = rtrim(getenv('WWWROOT') ?: 'http://localhost:8080', '/');
$CFG->sslproxy  = (strpos($CFG->wwwroot, 'https://') === 0);  // TLS termina en Cloud Run
$CFG->dataroot  = getenv('MOODLEDATA') ?: '/moodledata';     // bucket montado
$CFG->admin     = 'admin';
$CFG->directorypermissions = 02777;

// Rendimiento con moodledata en Cloud Storage: cachés y temporales en el disco local de la instancia.
$CFG->localcachedir = '/tmp/moodle-localcache';
$CFG->cachedir      = '/tmp/moodle-cache';
$CFG->tempdir       = '/tmp/moodle-temp';
$CFG->backuptempdir = '/tmp/moodle-backup';
$CFG->session_handler_class = '\core\session\database';
$CFG->session_database_acquire_lock_timeout = 120;
$CFG->lock_factory = '\core\lock\db_record_lock_factory';

// Los participantes se cargan por CSV; el sitio no envía mails.
$CFG->noemailever = true;
$CFG->langotherroot = '/var/www/langpacks';   // paquete es incluido en la imagen

// Cron: Cloud Scheduler llama a /admin/cron.php?password=… (la instancia escala a cero entre llamadas).
$CFG->cronclionly = 0;
$CFG->cronremotepassword = getenv('CRON_PASSWORD') ?: '';

require_once(__DIR__ . '/lib/setup.php');
