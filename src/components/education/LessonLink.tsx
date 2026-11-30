import { Link } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { ACADEMY_LESSONS, type AcademyLessonKey } from '@/data/academyLinks';

export function LessonLink({ lesson }: { lesson?: AcademyLessonKey }) {
  if (!lesson) return null;
  const l = ACADEMY_LESSONS[lesson];
  return (
    <Link to={`/academy/lesson/${l.id}`} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
      <GraduationCap className="h-3 w-3" /> Learn more: {l.title}
    </Link>
  );
}
