"""Script reset dữ liệu lộ trình demo và dọn dẹp tài khoản kiểm thử."""

import asyncio
import logging
from sqlalchemy import select, delete
from app.core.db import SessionLocal
from app.models.models import User
from app.models.curriculum import (
    CurriculumTrack,
    CurriculumUserEnrollment,
    CurriculumUserItemProgress,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


async def reset_demo_data():
    async with SessionLocal() as db:
        # 1. Reset 2600501 - 2600503 về trạng thái CHƯA CÓ LỘ TRÌNH (0 enrollment)
        test_students = (
            await db.scalars(
                select(User).where(User.student_code.in_(["2600501", "2600502", "2600503"]))
            )
        ).all()
        test_ids = [u.id for u in test_students]

        if test_ids:
            # Xoá tiến độ mục
            await db.execute(
                delete(CurriculumUserItemProgress).where(
                    CurriculumUserItemProgress.user_id.in_(test_ids)
                )
            )
            # Xoá lộ trình đăng ký
            await db.execute(
                delete(CurriculumUserEnrollment).where(
                    CurriculumUserEnrollment.user_id.in_(test_ids)
                )
            )
            logger.info("Đã xóa toàn bộ lộ trình của sinh viên 2600501..2600503 (về 0 enrollment).")

        # 2. Xóa các tài khoản tạm được tạo trong quá trình chạy E2E (26008xx, 26009xx)
        temp_users = (
            await db.scalars(
                select(User).where(
                    User.student_code.like("26008%") | User.student_code.like("26009%")
                )
            )
        ).all()
        temp_ids = [u.id for u in temp_users]
        if temp_ids:
            await db.execute(
                delete(CurriculumUserItemProgress).where(
                    CurriculumUserItemProgress.user_id.in_(temp_ids)
                )
            )
            await db.execute(
                delete(CurriculumUserEnrollment).where(
                    CurriculumUserEnrollment.user_id.in_(temp_ids)
                )
            )
            await db.execute(delete(User).where(User.id.in_(temp_ids)))
            logger.info(f"Đã dọn dẹp {len(temp_ids)} tài khoản tạm E2E.")

        # 3. Đảm bảo 2600601..2600606 có đúng các lộ trình chuẩn
        # Kiểm tra tracks
        web_track = await db.scalar(select(CurriculumTrack).where(CurriculumTrack.code == "WEB"))
        aiml_track = await db.scalar(select(CurriculumTrack).where(CurriculumTrack.code == "AIML"))

        demo_users = (
            await db.scalars(
                select(User).where(
                    User.student_code.in_([
                        "2600601", "2600602", "2600603", "2600604", "2600605", "2600606"
                    ])
                )
            )
        ).all()
        user_by_code = {u.student_code: u for u in demo_users}

        # Đếm lại số lượng enrollment của demo
        total_demo_enr = 0
        for code, u in user_by_code.items():
            enrs = (
                await db.scalars(
                    select(CurriculumUserEnrollment).where(
                        CurriculumUserEnrollment.user_id == u.id
                    )
                )
            ).all()
            total_demo_enr += len(enrs)
            logger.info(f"Sinh viên demo {code}: {len(enrs)} lộ trình.")

        await db.commit()
        logger.info(f"Hoàn tất reset. Tổng số lộ trình của demo 2600601..2600606: {total_demo_enr}.")


if __name__ == "__main__":
    asyncio.run(reset_demo_data())
