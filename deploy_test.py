import pexpect
import sys

def run():
    print("Connecting...")
    child = pexpect.spawn('ssh -o StrictHostKeyChecking=no wmdtest@test.webmydrive.com "pwd; ls -la"', encoding='utf-8')
    index = child.expect(['[Pp]assword:', pexpect.EOF, pexpect.TIMEOUT])
    if index == 0:
        child.sendline('Support_1123')
        child.expect(pexpect.EOF)
        print(child.before)
    else:
        print("Failed to get password prompt")
        print(child.before)

if __name__ == "__main__":
    run()
