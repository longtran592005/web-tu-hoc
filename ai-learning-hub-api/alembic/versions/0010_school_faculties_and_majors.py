"""0010 - School faculties and 10 official academic majors."""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "faculties" not in tables:
        op.create_table(
            "faculties",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("code", sa.String(32), unique=True, nullable=False),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("name_en", sa.String(255), nullable=True),
            sa.Column("short_name", sa.String(64), nullable=True),
            sa.Column("description", sa.String(500), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    columns_in_majors = {col["name"] for col in insp.get_columns("majors")}
    if "faculty_id" not in columns_in_majors:
        op.add_column(
            "majors",
            sa.Column(
                "faculty_id",
                sa.String(64),
                sa.ForeignKey("faculties.id", ondelete="SET NULL"),
                nullable=True,
            ),
        )

    # Seed 3 faculties (idempotent)
    bind.execute(
        sa.text(
            """
            INSERT INTO faculties (id, code, name, name_en, short_name, created_at)
            VALUES
                (
                    'fac_tech', 'CNKT', 'Khoa Công nghệ và Kỹ thuật',
                    'Faculty of Technology and Engineering', 'CN&KT', NOW()
                ),
                (
                    'fac_econ_law', 'KTLQHQT', 'Khoa Kinh tế, Luật và Quan hệ quốc tế',
                    'Faculty of Economics, Law and International Relations', 'KT-Luật-QHQT', NOW()
                ),
                (
                    'fac_edu', 'SPGD', 'Khoa Sư phạm và Giáo dục',
                    'Faculty of Education and Pedagogy', 'SP&GD', NOW()
                )
            ON CONFLICT (id) DO UPDATE SET
                code = EXCLUDED.code,
                name = EXCLUDED.name,
                name_en = EXCLUDED.name_en,
                short_name = EXCLUDED.short_name;
            """
        )
    )

    # Chuyển các khóa ngoại ở bảng courses trỏ về maj_cntt nếu trỏ chuyên ngành cũ
    bind.execute(
        sa.text(
            """
            UPDATE courses SET major_id = 'maj_cntt'
            WHERE major_id IN ('maj_se', 'maj_cs', 'maj_ds', 'maj_cn');
            """
        )
    )

    # Xóa các chuyên ngành cũ không còn dùng
    bind.execute(
        sa.text(
            """
            DELETE FROM majors WHERE id IN ('maj_se', 'maj_cs', 'maj_ds', 'maj_cn');
            """
        )
    )

    # Seed 10 official academic majors (idempotent)
    bind.execute(
        sa.text(
            """
            INSERT INTO majors (id, code, name, faculty, faculty_id, total_credits)
            VALUES
                ('maj_qlkt', 'QLKT', 'Kinh tế',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135),
                ('maj_qtkd', 'QTKD', 'Quản trị kinh doanh',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135),
                ('maj_tcnh', 'TCNH', 'Tài chính - Ngân hàng',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135),
                ('maj_kt', 'KT', 'Kế toán',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135),
                ('maj_cntt', 'CNTT', 'Công nghệ thông tin',
                 'Khoa Công nghệ và Kỹ thuật', 'fac_tech', 140),
                ('maj_ck', 'CK', 'Công nghệ kỹ thuật cơ khí',
                 'Khoa Công nghệ và Kỹ thuật', 'fac_tech', 140),
                ('maj_ddt', 'DDT', 'Công nghệ kỹ thuật điện, điện tử',
                 'Khoa Công nghệ và Kỹ thuật', 'fac_tech', 140),
                ('maj_luat', 'LUAT', 'Luật',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135),
                ('maj_cct', 'CCT', 'Chính trị học',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135),
                ('maj_qhqt', 'QHQT', 'Quan hệ quốc tế',
                 'Khoa Kinh tế, Luật và Quan hệ quốc tế', 'fac_econ_law', 135)
            ON CONFLICT (id) DO UPDATE SET
                code = EXCLUDED.code,
                name = EXCLUDED.name,
                faculty = EXCLUDED.faculty,
                faculty_id = EXCLUDED.faculty_id,
                total_credits = EXCLUDED.total_credits;
            """
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "majors" in tables:
        columns_in_majors = {col["name"] for col in insp.get_columns("majors")}
        if "faculty_id" in columns_in_majors:
            op.drop_constraint("majors_faculty_id_fkey", "majors", type_="foreignkey")
            op.drop_column("majors", "faculty_id")

    if "faculties" in tables:
        op.drop_table("faculties")
