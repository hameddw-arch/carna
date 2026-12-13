import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { fetchListing, updateListing, uploadListingImages, fetchGovernorates } from '../lib/queries/index';
import ListingForm, { type ListingFormResult } from '../components/listing/ListingForm';
import type { ListingRow } from '../types';
import Icon from '../components/Icon';

export default function EditAdPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listing, setListing] = useState<ListingRow | null>(null);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);

  useEffect(() => {
    fetchGovernorates().then(data => {
      setDbGovernorates(data.filter(g => g.is_active).map(g => g.name));
    }).catch(console.error);

    if (!id) return;
    fetchListing(id)
      .then(data => {
        // Prevent editing if the current user doesn't own the listing
        if (user && data.user_id !== user.id) {
          setError('ليس لديك صلاحية لتعديل هذا الإعلان');
        } else {
          setListing(data);
          setExistingImages((data.images ?? []).filter((u: string) => u !== '/placeholder-car.svg'));
        }
      })
      .catch(err => {
        console.error(err);
        setError('تعذر تحميل بيانات الإعلان');
      })
      .finally(() => setLoading(false));
  }, [id, user]);

  const handleSubmit = async ({ data, newImages }: ListingFormResult): Promise<boolean> => {
    if (!user || !id) {
      setError('يجب تسجيل الدخول لتعديل إعلان');
      return false;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await updateListing(id, data);
      // Only the newly uploaded images; the existing ones are already linked.
      await uploadListingImages(id, newImages.map(i => i.url), existingImages.length);
      setShowSuccess(true);
      setTimeout(() => navigate('/dashboard'), 2000);
      return true;
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء تعديل الإعلان');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;
  }

  if (showSuccess) {
    return (
      <div className="bg-background min-h-screen">
        <main className="mt-24 mb-16 px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full flex flex-col gap-lg">
          <div className="bg-verification-blue/10 border border-verification-blue rounded-xl p-xl flex flex-col items-center justify-center text-center py-20">
            <Icon name="check_circle" className="text-[64px] text-verification-blue mb-md" />
            <h2 className="font-headline-md text-headline-md text-primary mb-sm font-bold">تم تعديل إعلانك بنجاح!</h2>
            <p className="font-body-md text-body-md text-tertiary">جاري توجيهك إلى لوحة التحكم...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-background min-h-screen text-on-surface">
      <main className="py-lg px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full flex flex-col gap-lg">
        <section className="flex flex-col gap-base max-w-3xl w-full mx-auto">
          <h1 className="font-headline-lg text-headline-lg text-primary">تعديل الإعلان</h1>
          <p className="font-body-md text-body-md text-tertiary">قم بتحديث تفاصيل سيارتك بدقة.</p>
          {error && <div role="alert" className="bg-error/10 text-error p-sm rounded-lg font-bold">{error}</div>}
        </section>
        {listing && (
          <ListingForm
            initial={listing}
            existingImages={existingImages}
            governorates={dbGovernorates}
            phone={user?.phone}
            submitLabel="حفظ التعديلات"
            submitting={isSubmitting}
            onSubmit={handleSubmit}
            onCancel={() => navigate(-1)}
          />
        )}
      </main>
    </div>
  );
}
