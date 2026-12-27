# Antigo. A imagem atual sai do Dockerfile da raiz; só o terraform/ ainda aponta para cá.
FROM nginx:alpine

COPY . /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
