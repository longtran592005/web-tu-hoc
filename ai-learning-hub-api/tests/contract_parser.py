import re
from pathlib import Path

CONTRACT_PATH = Path(__file__).resolve().parents[1] / "docs" / "API_CONTRACT.md"


def parse_section_0_endpoints() -> list[tuple[str, str, str, str]]:
    """
    Parses docs/API_CONTRACT.md Section 0 index table:
    | Service | Method | Path | Quyền | Tốn lượt AI |
    """
    if not CONTRACT_PATH.exists():
        raise FileNotFoundError(f"{CONTRACT_PATH} does not exist.")

    content = CONTRACT_PATH.read_text(encoding="utf-8")

    # Extract only Section 0
    section_0_match = re.search(
        r"## 0\. Bảng endpoint tổng hợp\s*\n(.*?)\n---",
        content,
        re.DOTALL,
    )
    if not section_0_match:
        raise ValueError("Could not find Section 0 in docs/API_CONTRACT.md")

    section_0_text = section_0_match.group(1)

    pattern = re.compile(
        r"^\|\s*`([^`]+)`\s*\|\s*`([A-Z]+)`\s*\|\s*`([^`]+)`\s*\|\s*([^|]+)\|\s*([^|]+)\|",
        re.MULTILINE,
    )
    matches = pattern.findall(section_0_text)
    results = []
    for service, method, path, perm, _ai_cost in matches:
        results.append((service.strip(), method.strip(), path.strip(), perm.strip()))
    return results


def parse_section_0_full() -> list[tuple[str, str, str, str, str, str]]:
    """Parse đủ 6 cột §0: service, method, path, perm, ai_cost, status.

    Cột "Trạng thái" (THẬT / THẬT-TỐI-THIỂU / STUB 501) có thể trống ở hợp đồng cũ.
    """
    if not CONTRACT_PATH.exists():
        raise FileNotFoundError(f"{CONTRACT_PATH} does not exist.")

    content = CONTRACT_PATH.read_text(encoding="utf-8")
    section_0_match = re.search(r"## 0\. Bảng endpoint tổng hợp\s*\n(.*?)\n---", content, re.DOTALL)
    if not section_0_match:
        raise ValueError("Could not find Section 0 in docs/API_CONTRACT.md")
    section_0_text = section_0_match.group(1)

    pattern = re.compile(
        r"^\|\s*`([^`]+)`\s*\|\s*`([A-Z]+)`\s*\|\s*`([^`]+)`\s*\|"
        r"\s*([^|]+?)\s*\|\s*([^|]+?)\s*(?:\|\s*([^|]+?)\s*)?\|$",
        re.MULTILINE,
    )
    results = []
    for service, method, path, perm, ai_cost, status in pattern.findall(section_0_text):
        results.append(
            (
                service.strip(),
                method.strip(),
                path.strip(),
                perm.strip(),
                ai_cost.strip(),
                status.strip(),
            )
        )
    return results


def get_endpoints_by_service() -> dict[str, list[tuple[str, str]]]:
    endpoints = parse_section_0_endpoints()
    by_svc: dict[str, list[tuple[str, str]]] = {}
    for svc, method, path, _ in endpoints:
        by_svc.setdefault(svc, []).append((method, path))
    return by_svc


if __name__ == "__main__":
    by_svc = get_endpoints_by_service()
    total = sum(len(v) for v in by_svc.values())
    print(f"Total endpoints in Section 0: {total}")
    for svc, eps in sorted(by_svc.items()):
        print(f"  {svc}: {len(eps)} endpoints")
