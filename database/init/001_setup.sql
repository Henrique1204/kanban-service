\set app_password `cat /run/secrets/pg_app`
CREATE ROLE kanban LOGIN PASSWORD :'app_password';
CREATE DATABASE kanban OWNER kanban;
REVOKE CONNECT ON DATABASE kanban FROM PUBLIC;
