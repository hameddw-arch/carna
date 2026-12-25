import { formatSyp } from './format';
import { PromotionPurchaseError } from './queries/promotions';

// Arabic texts for promotion purchase/renewal errors (P2-03, P2-04).

export function arDateTime(iso: string) {
  return new Date(iso).toLocaleString('ar-SY-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
}
export function arDate(iso: string) {
  return new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { day: 'numeric', month: 'long' });
}

export function promotionErrorText(err: unknown): { text: string; toWallet?: boolean } {
  if (err instanceof PromotionPurchaseError) {
    switch (err.code) {
      case 'INSUFFICIENT_FUNDS':
        return { text: `رصيد المحفظة غير كافٍ${err.shortfall ? `، ينقصك ${formatSyp(err.shortfall)}` : ''}.`, toWallet: true };
      case 'BUMP_TOO_SOON':
        return { text: `يمكن رفع الإعلان مرة كل 24 ساعة${err.nextAt ? `. الرفع التالي بعد ${arDateTime(err.nextAt)}` : ''}.` };
      case 'LISTING_NOT_ACTIVE':
        return { text: 'يمكن ترويج الإعلانات النشطة فقط.' };
      case 'NOT_OWNER':
        return { text: 'هذا الإعلان ليس لك.' };
      case 'NOT_RENEWABLE':
        return { text: 'لا يمكن تجديد حملة مرفوضة أو قيد المراجعة.' };
      case 'SERVICE_NOT_ACTIVE':
        return { text: 'الورشة غير نشطة، فلا يمكن تجديد الحملة.' };
      case 'CAR_NOT_ACTIVE':
        return { text: 'يمكن ترويج السيارات المعروضة فقط. فعّل السيارة أولاً.' };
      case 'OFFICE_NOT_APPROVED':
        return { text: 'الترويج متاح بعد موافقة فريق كارنا على المكتب.' };
      case 'PRICE_NOT_FOUND':
      case 'TYPE_NOT_SUPPORTED':
        return { text: 'هذا النوع من الترويج غير متاح الآن.' };
      case 'not allowed':
        return { text: 'حسابك موقوف، فلا يمكنك الشراء.' };
    }
  }
  return { text: 'تعذّر إتمام العملية. لم يُخصم شيء، حاول مرة أخرى.' };
}
