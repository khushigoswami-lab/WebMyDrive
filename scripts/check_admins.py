import urllib.request

req = urllib.request.Request(
    'http://test.webmydrive.com/list_admins.php',
    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
)
with urllib.request.urlopen(req) as resp:
    print(resp.read().decode())
