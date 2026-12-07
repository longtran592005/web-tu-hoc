'use client';

import { BookOpen, Building2, CheckCircle2, Clock, GraduationCap, Info, School, ShieldCheck, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  COHORTS,
  FACULTIES,
  LEADERSHIP,
  MAJORS,
  SCHOOL,
  classCodeFor,
} from '@/lib/school';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/common/page-header';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function AboutView() {
  const t = useTranslations('about');
  const locale = useLocale();
  const isEn = locale === 'en';

  // 1. Ban Giám hiệu
  const boardMembers = LEADERSHIP.filter((l) => l.isBoard);

  // 2. Khoa Công nghệ và Kỹ thuật (khoa chủ quản hệ thống)
  const techFaculty = FACULTIES.find((f) => f.id === 'fac_tech')!;
  const techLeaders = LEADERSHIP.filter((l) => l.unitId === 'fac_tech');
  const techMajors = MAJORS.filter((m) => m.facultyId === 'fac_tech');

  // 3. Các khoa khác
  const otherFaculties = FACULTIES.filter((f) => f.id !== 'fac_tech');

  // Mã ví dụ theo khóa
  const exampleStudentCodes: Record<string, string> = {
    DH12: '2300273',
    DH13: '2400158',
    DH14: '2500342',
    DH15: '2600165',
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Tiêu đề & Ghi chú nguồn */}
      <div>
        <PageHeader title={t('title')} description={t('subtitle')} />
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-primary">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          <span>{isEn ? SCHOOL.noteSourceEn : SCHOOL.noteSourceVi}</span>
        </div>
      </div>

      {/* Thông tin chung trường */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-xl font-bold">
                <School className="size-5 text-primary" aria-hidden="true" />
                <span>{isEn ? SCHOOL.nameEn : SCHOOL.name}</span>
                <Badge variant="outline" className="font-mono text-xs">
                  {SCHOOL.acronym}
                </Badge>
              </CardTitle>
              <CardDescription>{isEn ? SCHOOL.fullNameEn : SCHOOL.fullName}</CardDescription>
            </div>
            <Badge variant="secondary" className="text-xs">
              {t('sourceNote')}
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {/* Ban Giám hiệu */}
      <section aria-labelledby="board-heading" className="space-y-4">
        <div className="space-y-1">
          <h2 id="board-heading" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Building2 className="size-5 text-primary" aria-hidden="true" />
            <span>{t('boardTitle')}</span>
          </h2>
          <p className="text-xs text-muted-foreground">{t('boardSubtitle')}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {boardMembers.map((member) => (
            <Card key={member.name} className="border-border/70">
              <CardContent className="space-y-1 p-4 text-center">
                <p className="font-semibold">{member.name}</p>
                <p className="text-xs text-muted-foreground">{isEn ? member.titleEn : member.titleVi}</p>
                <p className="text-[11px] font-medium text-primary/80">{isEn ? member.unitEn : member.unitVi}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Khoa Công nghệ và Kỹ thuật (Nổi bật) */}
      <section aria-labelledby="tech-faculty-heading" className="space-y-4">
        <Card className="border-primary/40 shadow-sm">
          <CardHeader className="bg-primary/5 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 id="tech-faculty-heading" className="text-lg font-semibold text-foreground">
                    {isEn ? techFaculty.nameEn : techFaculty.nameVi}
                  </h2>
                  <Badge variant="default" className="text-xs">
                    {t('featuredFacultyBadge')}
                  </Badge>
                </div>
                <CardDescription>{t('techFacultySubtitle')}</CardDescription>
              </div>
              <Badge variant="outline" className="font-mono text-xs">
                {techFaculty.code}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            {/* Cán bộ khoa */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                <Users className="size-4" aria-hidden="true" />
                <span>{t('leadershipLabel')}</span>
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {techLeaders.map((leader) => (
                  <div
                    key={leader.name}
                    className="rounded-lg border border-border/80 bg-card p-3 text-center shadow-xs transition-colors hover:border-primary/50"
                  >
                    <p className="font-medium text-foreground">{leader.name}</p>
                    <p className="text-xs text-muted-foreground">{isEn ? leader.titleEn : leader.titleVi}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bảng ngành đào tạo */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                <BookOpen className="size-4" aria-hidden="true" />
                <span>{t('majorsTableTitle')}</span>
              </h3>
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableCaption className="text-xs text-muted-foreground">
                    {t('majorsTableCaptionTech')}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12 text-center">{t('colIndex')}</TableHead>
                      <TableHead className="w-28 font-mono">{t('colCode')}</TableHead>
                      <TableHead>{t('colName')}</TableHead>
                      <TableHead className="w-48 text-right">{t('colStatus')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {techMajors.map((major, idx) => (
                      <TableRow key={major.code} className={major.enabled ? 'bg-primary/5 font-medium' : undefined}>
                        <TableCell className="text-center text-xs text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="font-mono text-xs font-semibold">{major.code}</TableCell>
                        <TableCell>
                          <span>{isEn ? major.nameEn : major.nameVi}</span>
                          {major.enabled ? (
                            <span className="ml-2 text-xs text-primary font-normal">
                              ({isEn ? SCHOOL.majorNameEn : SCHOOL.majorNameFull})
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right">
                          {major.enabled ? (
                            <Badge variant="default" className="text-[11px] gap-1">
                              <CheckCircle2 className="size-3" aria-hidden="true" />
                              <span>{t('statusActive')}</span>
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[11px] text-muted-foreground">
                              {t('statusReady')}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Các khoa khác (Accordion / Thu gọn) */}
      <section aria-labelledby="other-faculties-heading" className="space-y-4">
        <div className="space-y-1">
          <h2 id="other-faculties-heading" className="text-lg font-semibold tracking-tight">
            {t('otherFacultiesTitle')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('otherFacultiesSubtitle')}</p>
        </div>

        <Accordion type="multiple" className="space-y-3">
          {otherFaculties.map((faculty) => {
            const facLeaders = LEADERSHIP.filter((l) => l.unitId === faculty.id);
            const facMajors = MAJORS.filter((m) => m.facultyId === faculty.id);

            return (
              <AccordionItem
                key={faculty.id}
                value={faculty.id}
                className="rounded-lg border border-border bg-card px-4 py-1"
              >
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex flex-wrap items-center gap-2 text-left">
                    <span className="font-semibold text-foreground">
                      {isEn ? faculty.nameEn : faculty.nameVi}
                    </span>
                    <Badge variant="outline" className="font-mono text-xs">
                      {faculty.code}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      ({facMajors.length} {isEn ? 'majors' : 'ngành'})
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-2">
                  {/* Cán bộ */}
                  {facLeaders.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {t('leadershipLabel')}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {facLeaders.map((leader) => (
                          <div key={leader.name} className="rounded-md border border-border/70 p-2.5 text-xs">
                            <span className="font-medium text-foreground">{leader.name}</span>
                            <span className="text-muted-foreground"> — {isEn ? leader.titleEn : leader.titleVi}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Danh sách ngành */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {t('majorsTableTitle')}
                    </p>
                    {facMajors.length > 0 ? (
                      <div className="overflow-x-auto rounded-md border border-border">
                        <Table>
                          <TableCaption className="text-xs text-muted-foreground">
                            {t('majorsTableCaptionEcon')}
                          </TableCaption>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-12 text-center">{t('colIndex')}</TableHead>
                              <TableHead className="w-24 font-mono">{t('colCode')}</TableHead>
                              <TableHead>{t('colName')}</TableHead>
                              <TableHead className="w-36 text-right">{t('colStatus')}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {facMajors.map((major, idx) => (
                              <TableRow key={major.code}>
                                <TableCell className="text-center text-xs text-muted-foreground">{idx + 1}</TableCell>
                                <TableCell className="font-mono text-xs font-semibold">{major.code}</TableCell>
                                <TableCell>{isEn ? major.nameEn : major.nameVi}</TableCell>
                                <TableCell className="text-right">
                                  <Badge variant="outline" className="text-[11px] text-muted-foreground">
                                    {t('statusReady')}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <p className="py-2 text-xs italic text-muted-foreground">{t('noMajorsYet')}</p>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </section>

      {/* Quy tắc Khóa, Lớp và Mã sinh viên */}
      <section aria-labelledby="cohorts-heading" className="space-y-4">
        <div className="space-y-1">
          <h2 id="cohorts-heading" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <GraduationCap className="size-5 text-primary" aria-hidden="true" />
            <span>{t('cohortsTitle')}</span>
          </h2>
          <p className="text-xs text-muted-foreground">{t('cohortsSubtitle')}</p>
        </div>

        <Card>
          <CardContent className="space-y-4 p-5">
            <p className="text-sm leading-relaxed text-foreground/90">{t('rulesDescription')}</p>

            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableCaption className="text-xs text-muted-foreground">
                  {t('cohortsTableCaption')}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('colCohort')}</TableHead>
                    <TableHead>{t('colClass')}</TableHead>
                    <TableHead>{t('colYears')}</TableHead>
                    <TableHead className="w-28 text-center">{t('colPrefix')}</TableHead>
                    <TableHead className="w-36 text-right">{t('colExample')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {COHORTS.map((c) => {
                    const sampleCode = exampleStudentCodes[c.dhCode] ?? `${c.prefix}00001`;
                    return (
                      <TableRow key={c.kCode}>
                        <TableCell className="font-medium">
                          {c.kCode} <span className="text-xs text-muted-foreground font-normal">({c.dhCode})</span>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{classCodeFor(c.dhCode, 'CNTT')}</TableCell>
                        <TableCell className="text-xs">
                          {c.startYear} – {c.endYear}
                        </TableCell>
                        <TableCell className="text-center font-mono font-semibold text-primary">{c.prefix}</TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold">{sampleCode}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground flex items-start gap-2">
              <Clock className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{t('systemScopeNote')}</span>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

