// Built-in text of the terms and privacy pages. The admin can replace it from
// the panel (system_settings page_terms / page_privacy); these stay the fallback.
import { useEffect, useState } from 'react'
import { fetchPageContent, type PageKey, type PageSection } from './queries/adminTools'

export const DEFAULT_TERMS: PageSection[] = [
  { title: '1. قبول الشروط', body: 'باستخدامك لموقع كارنا (carna.online) فإنك توافق على هذه الشروط. إذا كنت لا توافق على أي بند من هذه الشروط، يرجى التوقف عن استخدام الموقع.' },
  { title: '2. طبيعة المنصة', body: 'كارنا هي منصة إعلانات مبوبة للسيارات — تتيح للأفراد والوكلاء عرض سياراتهم للبيع. كارنا لا تشارك في أي عملية بيع أو شراء ولا تتحمل أي مسؤولية عن صحة بيانات الإعلانات أو موثوقية البائعين.' },
  { title: '3. مسؤولية البائع', body: 'البائع وحده مسؤول عن دقة المعلومات المدخلة في إعلانه (السعر، الحالة، الصور، السنة، الكيلومتراج). كارنا تحتفظ بحق رفض أو حذف أي إعلان مخالف للشروط دون إشعار مسبق.' },
  { title: '4. مسؤولية المشتري', body: 'على المشتري التحقق من بيانات السيارة والتواصل المباشر مع البائع قبل إتمام أي صفقة. ننصح بشدة بإجراء فحص فني قبل الشراء عبر أحد مراكز الفحص المعتمدة المدرجة في الموقع.' },
  { title: '5. الإعلانات المحظورة', body: 'يُمنع نشر إعلانات لسيارات مسروقة أو مزورة الوثائق أو تحتوي على صور مضللة أو معلومات كاذبة. المخالفة تؤدي إلى الحظر الدائم.' },
  { title: '6. الخصوصية', body: 'رقم هاتفك المسجّل لا يُعرض للزوار مباشرة. قد يتم التواصل بين البائع والمشتري عبر قنوات خارجية بعد موافقة الطرفين.' },
  { title: '7. الإعلانات المدفوعة', body: 'الإعلانات المميزة (Featured) تُقدَّم مقابل رسوم من رصيد المحفظة. الرسوم غير قابلة للاسترداد بعد تفعيل الباقة.' },
  { title: '8. تعديل الشروط', body: 'تحتفظ كارنا بحق تعديل هذه الشروط في أي وقت. سيتم إشعار المستخدمين المسجلين بأي تغييرات جوهرية.' },
]

export const DEFAULT_PRIVACY: PageSection[] = [
  { title: '1. جمع البيانات', body: 'نجمع فقط البيانات الضرورية لتشغيل المنصة: (الاسم، رقم الهاتف، والبريد الإلكتروني إن وجد). رقم هاتفك يظل محمياً ولا يظهر للعموم إلا عند موافقتك الصريحة أو من خلال قنوات تواصل آمنة.' },
  { title: '2. استخدام البيانات', body: 'تُستخدم بياناتك لتسهيل تواصلك مع المشترين/البائعين، ولتزويدك بإشعارات تخص إعلاناتك. لا نقوم ببيع بياناتك لأي طرف ثالث.' },
  { title: '3. حماية البيانات', body: 'نستخدم بروتوكولات تشفير قياسية لحماية بيانات حسابك وعمليات محفظتك من الوصول غير المصرح به.' },
  { title: '4. ملفات الارتباط (Cookies)', body: 'نستخدم الكوكيز فقط للحفاظ على تسجيل دخولك وتحسين تجربة التصفح وحفظ تفضيلاتك (مثل الوضع الداكن).' },
  { title: '5. حذف الحساب', body: 'يمكنك طلب حذف حسابك وكافة بياناتك وإعلاناتك في أي وقت عبر التواصل مع الدعم الفني، وسيتم الحذف خلال 7 أيام عمل.' },
]

/** The page's sections: the admin's text once it loads, the built-in text until then or if none is stored. */
export function usePageContent(key: PageKey, fallback: PageSection[]) {
  const [state, setState] = useState<{ sections: PageSection[]; updatedAt: string | null }>({ sections: fallback, updatedAt: null })
  useEffect(() => {
    let alive = true
    fetchPageContent(key).then(c => { if (alive && c) setState({ sections: c.sections, updatedAt: c.updated_at }) })
    return () => { alive = false }
  }, [key])
  return state
}
