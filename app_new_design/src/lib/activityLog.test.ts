import { describe, expect, it } from 'vitest';
import { logBadge } from './activityLog';

describe('logBadge', () => {
  it.each([
    ['delete', 'رفض طلب تسجيل ورشة', 'رفض'],
    ['create', 'قبول إعلان: تويوتا', 'قبول'],
    ['add', 'قبول طلب تسجيل ورشة', 'قبول'],
    ['update', 'رفض مكتب التأجير', 'رفض'],
    ['add', 'موافقة على حملة بانر', 'قبول'],
    ['delete', 'إيقاف إعلان المعرض', 'إيقاف'],
    ['add', 'استئناف إعلان المعرض', 'استئناف'],
    ['delete', 'حذف إعلان', 'حذف'],
    ['add', 'إضافة محافظة جديدة: حمص', 'إضافة'],
    ['update', 'توثيق مكتب التأجير', 'تعديل'],
    ['edit', 'تحديث إعدادات', 'تعديل'],
  ])('%s + «%s» is «%s»', (type, action, label) => {
    expect(logBadge(type, action).label).toBe(label);
  });
});
