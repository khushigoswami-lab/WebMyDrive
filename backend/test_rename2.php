<?php
require 'config/env.php';
require 'helpers/JwtHelper.php';

$_SERVER['REQUEST_METHOD'] = 'PATCH';
$_SERVER['REQUEST_URI'] = '/api/admin/users/2/rename';
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . JwtHelper::generateToken(1, 'SUPERADMIN');

// We must override php://input by mocking the Request object or just letting the router run but Request reads php://input.
// Wait, we can just instantiate Request and set it. But index.php creates a new Request().
// Since we can't write to php://input, let's just make a curl request via PHP using curl_exec!

$ch = curl_init('http://localhost:4000/api/admin/users/2/rename');
curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'PATCH');
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(['newEmail' => 'accounts8@webmydrive.com']));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'Authorization: Bearer ' . JwtHelper::generateToken(1, 'SUPERADMIN')
]);
echo curl_exec($ch);
