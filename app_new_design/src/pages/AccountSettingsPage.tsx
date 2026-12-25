import { useState, useEffect } from "react";
import DashboardLayout from '../components/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { updateUserProfile, uploadAvatar, deactivateMyAccount, setMyPhone, toLocalPhone } from '../lib/queries/index';
import { supabase } from '../lib/supabase';
import { Link, useNavigate } from "react-router-dom";
import Icon from '../components/Icon';
import PageLoading from '../components/ui/PageLoading';
import { BTN_OUTLINE, BTN_PRIMARY, CARD, FIELD, FIELD_LABEL, H1, H2, LEAD } from '../components/ui/styles';

export default function AccountSettingsPage() {
  const { user, setUser, loading, logout } = useAuth();
  const navigate = useNavigate();
  
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  
  
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [passwordData, setPasswordData] = useState({
    new: '',
    confirm: ''
  });
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        phone: toLocalPhone(user.phone),
      });
    }
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    const phone = formData.phone.trim();
    if (!/^09\d{8}$/.test(phone)) {
      setMessage('حدث خطأ: الرقم يجب أن يبدأ بـ 09 ويتكون من 10 أرقام');
      return;
    }
    setIsSaving(true);
    setMessage('');
    try {
      // name goes through the column grant; phone only through set_my_phone (migration 21).
      const updatedUser = await updateUserProfile(user.id, { name: formData.name });
      let storedPhone = user.phone;
      if (phone !== toLocalPhone(user.phone)) storedPhone = await setMyPhone(phone);
      setUser({ ...user, name: updatedUser.name, phone: storedPhone });
      setMessage('تم حفظ التغييرات بنجاح');
    } catch (err: any) {
      setMessage('حدث خطأ: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (passwordData.new !== passwordData.confirm) {
      setPasswordMessage('كلمات المرور غير متطابقة');
      return;
    }
    if (passwordData.new.length < 6) {
      setPasswordMessage('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
      return;
    }
    
    setIsSavingPassword(true);
    setPasswordMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ password: passwordData.new });
      if (error) throw error;
      setPasswordMessage('تم تحديث كلمة المرور بنجاح');
      setPasswordData({ new: '', confirm: '' });
    } catch (err: any) {
      setPasswordMessage('حدث خطأ: ' + err.message);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    
    setIsUploadingAvatar(true);
    try {
      const newAvatarUrl = await uploadAvatar(user.id, file);
      if (newAvatarUrl) {
        setUser({ ...user, avatar_url: newAvatarUrl });
        setMessage('تم تحديث الصورة الشخصية بنجاح');
      }
    } catch (err: any) {
      setMessage('حدث خطأ أثناء رفع الصورة: ' + err.message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    try {
      // Soft-deactivation on the server (migration 14); full deletion needs an admin action.
      await deactivateMyAccount();
      await logout();
      navigate('/');
    } catch (error) {
      alert('حدث خطأ أثناء إغلاق الحساب');
    }
  };

  if (loading) return <PageLoading />;
  if (!user) return <div className="p-xl text-center">الرجاء تسجيل الدخول</div>;

  const failed = (text: string) => !text.includes('نجاح');

  return (
    <DashboardLayout>
      <main className="flex-grow px-margin-mobile md:px-margin-desktop py-md md:py-lg max-w-4xl w-full">
        <h1 className={H1}>إعدادات الحساب</h1>
        <p className={`${LEAD} mb-lg`}>بياناتك وكلمة المرور وإغلاق الحساب.</p>

        <div className="space-y-lg">
          <section className={`${CARD} p-md`}>
            <h2 className={`${H2} mb-md`}>الملف الشخصي</h2>
            <div className="flex flex-col md:flex-row gap-lg">
              <label className="relative flex flex-col items-center gap-xs w-28 shrink-0 cursor-pointer self-start focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-accent-yellow rounded-lg">
                <span className="relative block w-24 h-24 rounded-full overflow-hidden border border-border-light bg-surface-container">
                  {user.avatar_url ? (
                    <img alt="صورة الملف الشخصي" className="w-full h-full object-cover" src={user.avatar_url} />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-on-surface-variant">
                      <Icon name="person" className="text-[48px]" />
                    </span>
                  )}
                  {isUploadingAvatar && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50">
                      <Icon name="progress_activity" className="text-white animate-spin" />
                    </span>
                  )}
                </span>
                <span className="text-label-lg text-text-primary underline underline-offset-4 decoration-outline">
                  {isUploadingAvatar ? 'جاري الرفع' : 'تغيير الصورة'}
                </span>
                <input type="file" accept="image/*" onChange={handleAvatarUpload} disabled={isUploadingAvatar} className="sr-only" />
              </label>
              <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-md">
                <div>
                  <label htmlFor="acc-name" className={FIELD_LABEL}>الاسم الكامل</label>
                  <input id="acc-name" className={FIELD} type="text" autoComplete="name" value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="acc-phone" className={FIELD_LABEL}>رقم الهاتف</label>
                  <input id="acc-phone" className={FIELD} dir="ltr" type="tel" autoComplete="tel" value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="acc-email" className={FIELD_LABEL}>البريد الإلكتروني (لا يمكن تغييره)</label>
                  <input id="acc-email" className={FIELD} dir="ltr" disabled type="email" value={user.email || ''} />
                </div>
              </div>
            </div>
            <div className="mt-md flex flex-wrap items-center gap-md">
              <button type="button" onClick={handleSave} disabled={isSaving} className={BTN_PRIMARY}>
                {isSaving ? 'جاري الحفظ' : 'حفظ التغييرات'}
              </button>
              <p role="status" className={`text-body-md ${failed(message) ? 'text-error' : 'text-on-success-container'}`}>{message}</p>
            </div>
          </section>

          <section className={`${CARD} p-md`}>
            <h2 className={`${H2} mb-md`}>كلمة المرور</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
              <div>
                <label htmlFor="acc-pass" className={FIELD_LABEL}>كلمة المرور الجديدة</label>
                <input id="acc-pass" className={FIELD} type="password" autoComplete="new-password" value={passwordData.new}
                  onChange={e => setPasswordData({ ...passwordData, new: e.target.value })} />
              </div>
              <div>
                <label htmlFor="acc-pass2" className={FIELD_LABEL}>تأكيد كلمة المرور</label>
                <input id="acc-pass2" className={FIELD} type="password" autoComplete="new-password" value={passwordData.confirm}
                  onChange={e => setPasswordData({ ...passwordData, confirm: e.target.value })} />
              </div>
            </div>
            <div className="mt-md flex flex-wrap items-center gap-md">
              <button type="button" onClick={handleUpdatePassword}
                disabled={isSavingPassword || !passwordData.new || !passwordData.confirm} className={BTN_OUTLINE}>
                {isSavingPassword ? 'جاري التحديث' : 'تحديث كلمة المرور'}
              </button>
              <p role="status" className={`text-body-md ${failed(passwordMessage) ? 'text-error' : 'text-on-success-container'}`}>{passwordMessage}</p>
            </div>
          </section>

          <section className={`${CARD} p-md`}>
            <h2 className={`${H2} mb-xs`}>إغلاق الحساب</h2>
            <p className={`${LEAD} mb-md`}>
              تتوقف إعلاناتك النشطة فور إغلاق الحساب. لحذف بياناتك نهائياً <Link to="/contact" className="text-text-primary underline underline-offset-4">تواصل مع فريق كارنا</Link>.
            </p>
            <button type="button" onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center justify-center min-h-12 px-lg rounded-lg border border-error text-error font-bold text-label-lg hover:bg-error/10">
              إغلاق الحساب
            </button>
          </section>
        </div>
      </main>

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/60 z-[1000] flex items-center justify-center p-md">
          <div role="alertdialog" aria-modal="true" aria-labelledby="close-acc-title" className={`${CARD} p-lg max-w-sm w-full`}>
            <h2 id="close-acc-title" className={`${H2} mb-xs`}>إغلاق حسابك؟</h2>
            <p className="text-body-md text-on-surface-variant mb-lg">تتوقف إعلاناتك النشطة ويُسجَّل خروجك من الموقع.</p>
            <div className="flex gap-sm">
              <button type="button" autoFocus onClick={() => setShowDeleteConfirm(false)} className={`${BTN_OUTLINE} flex-1`}>تراجع</button>
              <button type="button" onClick={handleDeleteAccount} className="flex-1 min-h-12 rounded-lg bg-error text-white font-bold text-label-lg hover:opacity-90">إغلاق الحساب</button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
