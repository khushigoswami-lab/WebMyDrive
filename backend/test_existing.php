<?php
require 'config/env.php';
require 'config/database.php';
require 'helpers/Request.php';
require 'helpers/Response.php';
require 'helpers/Logger.php';
require 'controllers/AdminController.php';

$req = new Request();
$controller = new AdminController();
try {
    $controller->getExistingUsers($req);
} catch (Exception $e) {
    echo "Error: " . $e->getMessage();
}
