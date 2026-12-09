<?php
declare(strict_types=1);
$root = dirname(__DIR__);
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('X-Content-Type-Options: nosniff');
if ($path === '/_stage_health') {
    header('Content-Type: text/plain');
    echo 'ok';
    exit;
}
$hash = getenv('STAGING_ACCESS_HASH') ?: '';
$key = getenv('APP_KEY') ?: '';
if (!preg_match('/^[a-f0-9]{64}$/D', $hash) || !$key) {
    http_response_code(503);
    exit('Staging is not configured.');
}
$cookie = $_COOKIE['arbiter_stage_access'] ?? '';
$stamp = ctype_digit(explode('.', $cookie, 2)[0]) ? (int) explode('.', $cookie, 2)[0] : 0;
$sign = static fn (int $t): string => $t . '.' . hash_hmac('sha256', "arbiter-staging:$t:$hash", $key);
if ($path === '/_stage_access' && $method === 'POST') {
    $pass = $_POST['password'] ?? '';
    if (is_string($pass) && strlen($pass) <= 200 && hash_equals($hash, hash('sha256', $pass))) {
        $until = time() + 43200;
        setcookie('arbiter_stage_access', $sign($until), ['expires' => $until, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
        header('Location: /', true, 303);
        exit;
    }
    http_response_code(403);
}
if ($stamp < time() || $stamp > time() + 43200 || !hash_equals($sign($stamp), $cookie)) {
    if (str_starts_with($path, '/api/')) {
        http_response_code(403);
        header('Content-Type: application/json');
        exit('{"message":"Staging access is required."}');
    }
    header('Content-Type: text/html; charset=utf-8');
    exit('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arbiter Coffee Hub Staging</title><style>body{font:1rem system-ui;margin:12vh auto;padding:1.4rem;max-width:28rem;color:#143025;background:#f6faf7}form{display:grid;gap:1rem}input,button{font:inherit;padding:.8rem}button{background:#006837;color:#fff;border:0;border-radius:.3rem}</style><h1>Arbiter Coffee Hub</h1><p>Private staging · Test data only</p><form action="/_stage_access" method="post"><label for="p">Staging access code</label><input id="p" name="password" type="password" maxlength="200" required><button>Open staging</button></form></html>');
}
if (preg_match('#^/api/v1/payments/(gcash|maya|paypal)(/|$)#i', $path) || str_contains($path, '/webhook')) {
    http_response_code(403);
    header('Content-Type: application/json');
    exit('{"message":"External payments are disabled in staging."}');
}
if ($path === '/api/v1/orders' && $method === 'POST') {
    $payload = json_decode(file_get_contents('php://input'), true);
    if (($payload['payment_method'] ?? $_POST['payment_method'] ?? '') !== 'cash') {
        http_response_code(422);
        header('Content-Type: application/json');
        exit('{"message":"Use cash for test orders in staging."}');
    }
}
if (str_starts_with($path, '/api/') || str_starts_with($path, '/sanctum/') || $path === '/sitemap.xml') {
    require $root . '/backend/public/index.php';
    exit;
}
$base = str_starts_with($path, '/storage/') ? $root . '/backend/storage/app/public' : $root . '/staging-assets';
$relative = str_starts_with($path, '/storage/') ? substr($path, 9) : ltrim($path, '/');
$realBase = realpath($base);
$file = !str_contains($relative, "\0") ? realpath($base . '/' . $relative) : false;
$types = ['js'=>'text/javascript','css'=>'text/css','png'=>'image/png','svg'=>'image/svg+xml','webp'=>'image/webp','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','ico'=>'image/x-icon','woff2'=>'font/woff2','woff'=>'font/woff','webmanifest'=>'application/manifest+json','json'=>'application/json','txt'=>'text/plain','gif'=>'image/gif'];
$type = $types[strtolower(pathinfo($relative, PATHINFO_EXTENSION))] ?? null;
if ($realBase && $file && str_starts_with($file, $realBase . DIRECTORY_SEPARATOR) && is_file($file) && $type) {
    header('Content-Type: ' . $type);
    readfile($file);
    exit;
}
if ($method !== 'GET' && $method !== 'HEAD') { http_response_code(405); exit; }
if (str_contains(basename($path), '.')) { http_response_code(404); exit; }
header('Content-Type: text/html; charset=utf-8');
readfile($root . '/staging-assets/index.html');
