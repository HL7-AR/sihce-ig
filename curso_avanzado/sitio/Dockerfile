# Sitio estático del curso. Generar antes public/ con: node build.js
FROM nginx:1.27-alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/sitio.conf
COPY public/ /usr/share/nginx/html/
EXPOSE 8080
