# Makes the two pretend accounts for Rituals Test on the relay's /test seats, and leaves each window's key in its own data file.
# The real accounts live in a different place on the relay, which /test addresses can't reach.
import hashlib, json, os, subprocess, sys
relay, code_file, base = sys.argv[1:]

def post(path, body, token=None):   # curl, so it uses the Mac's own certificates; everything secret goes in through stdin
    head = f'header = "Authorization: Bearer {token}"\n' if token else ''
    conf = f'url = "{relay}{path}"\nheader = "Content-Type: application/json"\n{head}data = {json.dumps(json.dumps(body))}\n'
    return json.loads(subprocess.run(['curl', '-sf', '-m', '20', '-K', '-'], input=conf, text=True, capture_output=True, check=True).stdout)

def seat(who, token):
    fd = os.open(os.path.join(base, who, 'Rituals', 'bubsy-data.json'), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w') as f: json.dump({'tarotOn': True, 'duo': {'token': token, 'me': who}}, f)

noah = post('/pair', {'code': open(code_file).read().strip()})['token']
post('/wipe', {}, noah)
salt = os.urandom(16)   # the pretend password, worked out the same way the app does
proof = hashlib.pbkdf2_hmac('sha256', b'moon river tea', salt, 600000).hex()
bubsy = post('/setup', {'salt': salt.hex(), 'proof': proof})['token']
post('/approve', {'yes': True}, noah)
seat('noah', noah); seat('bubsy', bubsy)
print('both windows signed in')
