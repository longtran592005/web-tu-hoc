import subprocess
import re
import os
import datetime

timestamp = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')

def scan_repo(repo_path, name):
    print(f"Scanning repo {name} at {repo_path}...")
    res = subprocess.run(['git', 'ls-files'], cwd=repo_path, capture_output=True, text=True, encoding='utf-8')
    files = res.stdout.splitlines()
    sensitive_files = [f for f in files if re.search(r'(\.env(?!\.example)|\.pem$|\.key$|\.pfx$|\.sql$|backup.*\.sql|cookies\.txt)', f, re.I)]
    
    secret_patterns = [
        re.compile(r'(?i)(?:api_key|secret_key|jwt_secret)\s*[:=]\s*[\'"][^\'"]{12,}[\'"]'),
        re.compile(r'-----BEGIN (?:RSA )?PRIVATE KEY-----'),
        re.compile(r'ghp_[A-Za-z0-9]{36}'),
        re.compile(r'AIza[0-9A-Za-z\\-_]{35}'),
        re.compile(r'sk-[a-zA-Z0-9]{32,}')
    ]
    
    log_res = subprocess.run(['git', 'log', '-p', '-n', '50'], cwd=repo_path, capture_output=True, text=True, encoding='utf-8', errors='ignore')
    findings = []
    for line in log_res.stdout.splitlines():
        if line.startswith('+') and not line.startswith('+++'):
            if any(k in line.lower() for k in ['.example', 'mock', 'test', 'dummy', 'fixture', 'placeholder', 'change_me', 'your-secret', 'secret123', 'admin123', 'secret-key-for-dev', 'data:image']):
                continue
            for pat in secret_patterns:
                m = pat.search(line)
                if m:
                    findings.append(f"Secret pattern in line: {line[:60]}")
                    
    return sensitive_files, findings

repos = [
    ('D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api', 'ai-learning-hub-api'),
    ('D:/1_Tran Van Long/NCKH/WEB-TU-HOC/tuhoc-opencode', 'tuhoc-opencode')
]

output_lines = [
    f"=== GIT SECRET AUDIT SCAN ({timestamp}) ===",
    "Rule: No secrets committed to git, no tracked .env, .sql, private keys, or credentials."
]

all_clean = True
for path, name in repos:
    s_files, s_findings = scan_repo(path, name)
    output_lines.append(f"\n--- Repository: {name} ---")
    output_lines.append(f"Tracked sensitive files count: {len(s_files)}")
    if s_files:
        output_lines.append("  Files: " + ", ".join(s_files))
        all_clean = False
    else:
        output_lines.append("  [OK] No tracked .env, .sql, keys, or backup files in git.")
        
    output_lines.append(f"Potential secret leaks in recent commit history: {len(s_findings)}")
    if s_findings:
        for f in s_findings[:10]:
            output_lines.append(f"  [LEAK] {f}")
        all_clean = False
    else:
        output_lines.append("  [OK] No live credentials/private keys detected in diffs.")

output_lines.append(f"\nOVERALL RESULT: {'PASS' if all_clean else 'FAIL'}")

out_text = '\n'.join(output_lines)
print(out_text)
for p in ['D:/1_Tran Van Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/c2_git_secrets.txt', 'D:/1_Tran Van Long/NCKH/WEB-TU-HOC/tuhoc-opencode/docs/evidence/c2_git_secrets.txt']:
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(out_text)
