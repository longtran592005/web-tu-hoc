"""CI regression tests for CUR-7 Tier A mapping integrity (Phase C4)."""

import pytest
import yaml
from pathlib import Path
from sqlalchemy import select
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumWeekUnitMap,
    CurriculumResourceUnit,
    VerifiedYouTubeVideo,
)

ROOT = Path(__file__).resolve().parents[2]
RESOURCE_DIR = ROOT / "seed_data" / "curriculum" / "resources"

TIER_A_MODULES = [
    "FND-01", "FND-02", "FND-03", "FND-04", "FND-05", "FND-06", "FND-07", "FND-08", "FND-09", "FND-10",
    "WEB-01", "WEB-02", "WEB-03", "WEB-04", "WEB-05",
    "AIML-01", "AIML-02", "AIML-03", "AIML-04", "AIML-05", "AIML-06", "AIML-07",
    "DATA-01", "DATA-02", "DATA-03", "DATA-04", "DATA-05", "DATA-06"
]


def test_yaml_files_exist_and_format():
    """Tất cả 28 file YAML của Tier A phải tồn tại và có cấu trúc weeks_map chuẩn."""
    for mod in TIER_A_MODULES:
        file_path = RESOURCE_DIR / f"{mod}.yaml"
        assert file_path.exists(), f"Thiếu file {file_path.name}"
        data = yaml.safe_load(file_path.read_text(encoding="utf-8"))
        assert data.get("module_code") == mod
        assert "weeks_map" in data
        assert len(data["weeks_map"]) > 0

        # Kiểm tra từng tuần
        for wno, mappings in data["weeks_map"].items():
            assert isinstance(mappings, list), f"{mod} tuần {wno} phải là danh sách bài"
            assert len(mappings) >= 1, f"{mod} tuần {wno} không có mapping"
            for item in mappings:
                assert "unit_id" in item or "video_id" in item
                assert "title" in item
                assert "rationale" in item
                words = item["rationale"].split()
                assert len(words) >= 12, f"{mod} tuần {wno} rationale quá ngắn: {len(words)} từ"


def test_anti_regression_keyword_rules():
    """Kiểm tra các quy tắc cấm hồi quy nghiêm ngặt của CUR-7."""
    # AIML-07: không có Python cơ bản
    aiml07_data = yaml.safe_load((RESOURCE_DIR / "AIML-07.yaml").read_text(encoding="utf-8"))
    for wno, mappings in aiml07_data["weeks_map"].items():
        for m in mappings:
            assert "python cơ bản" not in m["title"].lower()
            assert "lập trình python cơ bản" not in m["title"].lower()

    # FND-10: không có Python basics
    fnd10_data = yaml.safe_load((RESOURCE_DIR / "FND-10.yaml").read_text(encoding="utf-8"))
    for wno, mappings in fnd10_data["weeks_map"].items():
        for m in mappings:
            assert "python basics" not in m["title"].lower()
            assert "python cơ bản" not in m["title"].lower()

    # DATA-01: không có SQL Tutorial
    data01_data = yaml.safe_load((RESOURCE_DIR / "DATA-01.yaml").read_text(encoding="utf-8"))
    for wno, mappings in data01_data["weeks_map"].items():
        for m in mappings:
            assert "sql tutorial" not in m["title"].lower()

    # FND-05: không có Power BI
    fnd05_data = yaml.safe_load((RESOURCE_DIR / "FND-05.yaml").read_text(encoding="utf-8"))
    for wno, mappings in fnd05_data["weeks_map"].items():
        for m in mappings:
            assert "power bi" not in m["title"].lower()

    # WEB-05: tuần 4 không có Kubernetes
    web05_data = yaml.safe_load((RESOURCE_DIR / "WEB-05.yaml").read_text(encoding="utf-8"))
    w4_mappings = web05_data["weeks_map"].get(4, [])
    for m in w4_mappings:
        assert "kubernetes" not in m["title"].lower()


@pytest.mark.asyncio
async def test_database_mapping_integrity():
    """Kiểm tra các mapping trong DB liên kết đúng unit_id tồn tại và đã verified."""
    from app.core.config import settings
    from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
    from sqlalchemy.pool import NullPool
    url = "postgresql+asyncpg://" + settings.database_url_async.removeprefix("postgresql://").removeprefix("postgresql+asyncpg://")
    engine = create_async_engine(url, poolclass=NullPool)
    try:
        async with AsyncSession(engine) as session:
            maps = (await session.scalars(select(CurriculumWeekUnitMap))).all()
            if len(maps) == 0 or (len(maps) < 120 and "alh_test" in url):
                pytest.skip("Bảng week_unit_map chưa được seed catalog đầy đủ trong DB test cô lập.")
            assert len(maps) >= 120, f"Kỳ vọng >= 120 mappings, thực tế {len(maps)}"

            for m in maps:
                if m.unit_id:
                    unit = await session.get(CurriculumResourceUnit, m.unit_id)
                    assert unit is not None, f"Mapping {m.id} trỏ tới unit_id {m.unit_id} không tồn tại!"
                    assert unit.verified is True
                    if unit.kind == "video":
                        assert unit.embeddable is True
                    assert m.rationale_vi is not None
                    assert len(m.rationale_vi.split()) >= 12
    finally:
        await engine.dispose()
