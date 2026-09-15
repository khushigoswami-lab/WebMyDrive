<?php
require 'config/env.php';
require 'config/database.php';
require 'helpers/Request.php';
require 'helpers/Response.php';
require 'helpers/Logger.php';
require 'controllers/AdminController.php';
require 'services/GoogleWorkspaceService.php';

$_SERVER['REQUEST_METHOD'] = 'PATCH';
$req = new Request();
$req->params['id'] = 2;
$req->body['newEmail'] = 'accounts3@webmydrive.com';
$c = new AdminController();
try {
    $c->renameUser($req);
} catch (Exception $e) {
    echo "Exception: " . $e->getMessage();
}
