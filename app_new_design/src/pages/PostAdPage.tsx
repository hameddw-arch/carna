import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { insertListing, uploadListingImages, fetchGovernorates } from '../lib/queries/index';
import SEO from '../components/SEO';
import ListingForm, { type ListingFormResult } from '../components/listing/ListingForm';
import Icon from '../components/Icon';

export default function PostAdPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);

  useEffect(() => {
    fetchGovernorates().then(data => {
      setDbGovernorates(data.filter(g => g.is_active).map(g => g.name));
    }).catch(console.error);
  }, []);

  const handleSubmit = async ({ data, newImages }: ListingFormResult): Promise<boolean> => {
    if (!user) {
      setError('يجب تسجيل الدخول لنشر إعلان');
      return false;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      // status: the server guard forces pending for non-admins anyway.
      const newListing = await insertListing({ ...data, user_id: user.id, status: 'pending' });
      if (newListing?.id) {
        await uploadListingImages(newListing.id, newImages.map(i => i.url));
      }
      setShowSuccess(true);
      setTimeout(() => navigate('/dashboard'), 2000);
      return true;
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء نشر الإعلان');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  if (showSuccess) {
    return (
      <div className="bg-background min-h-screen">
        <main className="mt-24 mb-16 px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full flex flex-col gap-lg">
          <div className="bg-verification-blue/10 border border-verification-blue rounded-xl p-xl flex flex-col items-center justify-center text-center py-20">
            <Icon name="check_circle" className="text-[64px] text-verification-blue mb-md" />
            <h2 className="font-headline-md text-headline-md text-primary mb-sm font-bold">تم إرسال إعلانك للمراجعة</h2>
            <p className="font-body-md text-body-md text-tertiary">سيظهر للزوار بعد موافقة الإدارة. جاري توجيهك إلى لوحة التحكم...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-background min-h-screen text-on-surface">
      <SEO
        title="أضف إعلان سيارة"
        description="أضف إعلان سيارتك على كارنا وابدأ البيع في دقائق. إعلانات سيارات مجانية لكل سوريا."
        url="/post-ad"
      />
      <main className="py-lg px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full flex flex-col gap-lg">
        <section className="flex flex-col gap-base max-w-3xl w-full mx-auto">
          <h1 className="font-headline-lg text-headline-lg text-primary">بيع سيارتك</h1>
          <p className="font-body-md text-body-md text-tertiary">أربع خطوات قصيرة، ويُحفظ ما تكتبه تلقائياً على هذا الجهاز.</p>
          {error && <div role="alert" className="bg-error/10 text-error p-sm rounded-lg font-bold">{error}</div>}
        </section>
        <ListingForm
          governorates={dbGovernorates}
          draftKey={user ? `carna:post-ad-draft:${user.id}` : undefined}
          phone={user?.phone}
          submitLabel="أرسل الإعلان للمراجعة"
          submitting={isSubmitting}
          onSubmit={handleSubmit}
          onCancel={() => navigate(-1)}
        />
      </main>
    </div>
  );
}
