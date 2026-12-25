import Icon from '../../components/Icon';

interface UsersTabContentProps {
  allUsers: any[];
  userSearch: string;
  onUserSearchChange: (search: string) => void;
  onToggleUserAdmin: (userId: string, currentIsAdmin: boolean) => void;
  onToggleUserBan: (userId: string, currentIsBanned: boolean) => void;
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
}

export function UsersTabContent({
  allUsers,
  userSearch,
  onUserSearchChange,
  onToggleUserAdmin,
  onToggleUserBan
}: UsersTabContentProps) {
  const filteredUsers = allUsers.filter(u =>
    u.email?.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.name?.toLowerCase().includes(userSearch.toLowerCase())
  );

  return (
    <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
      <div className="p-md border-b border-border-light space-y-md">
        <h2 className="font-headline-sm text-headline-sm">المستخدمون ({allUsers.length})</h2>
        <input
          type="text"
          placeholder="ابحث عن مستخدم..."
          value={userSearch}
          onChange={(e) => onUserSearchChange(e.target.value)}
          className="w-full px-md py-sm rounded border border-border-light text-body-sm"
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-right">
          <thead className="bg-surface-container-low text-tertiary text-label-sm border-b border-border-light">
            <tr>
              <th className="p-md font-medium">الاسم</th>
              <th className="p-md font-medium">البريد الإلكتروني</th>
              <th className="p-md font-medium">رقم الهاتف</th>
              <th className="p-md font-medium">الدور</th>
              <th className="p-md font-medium text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light text-body-sm">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-md text-center text-tertiary">لا توجد مستخدمون</td>
              </tr>
            ) : (
              filteredUsers.map(user => (
                <tr key={user.id} className="hover:bg-surface-container-lowest transition-colors">
                  <td className="p-md font-bold">{user.name || 'بدون اسم'}</td>
                  <td className="p-md">{user.email}</td>
                  <td className="p-md text-tertiary">{user.phone || '-'}</td>
                  <td className="p-md">
                    <span className={`px-2 py-1 rounded text-[12px] font-bold
                      ${user.is_admin ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-highest text-on-surface'}`}>
                      {user.is_admin ? 'مدير' : 'مستخدم عادي'}
                    </span>
                    {user.is_banned && (
                      <span className="mr-1 px-2 py-1 rounded text-[10px] font-bold text-white bg-red-600">محظور</span>
                    )}
                  </td>
                  <td className="p-md text-center whitespace-nowrap">
                    <button
                      onClick={() => onToggleUserAdmin(user.id, user.is_admin)}
                      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-tertiary hover:text-primary transition-colors"
                      title={user.is_admin ? 'إزالة صلاحيات مسؤول' : 'جعله مسؤول'}
                      aria-label={user.is_admin ? 'إزالة صلاحيات مسؤول' : 'جعله مسؤول'}
                    >
                      <Icon name={user.is_admin ? 'admin_panel_settings' : 'person'} className="text-[20px]" />
                    </button>
                    {!user.is_admin && (
                      <button
                        onClick={() => onToggleUserBan(user.id, !!user.is_banned)}
                        className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg transition-colors ${user.is_banned ? 'text-red-600 dark:text-red-400 hover:text-green-600' : 'text-tertiary hover:text-red-600'}`}
                        title={user.is_banned ? 'رفع الحظر' : 'حظر المستخدم'}
                        aria-label={user.is_banned ? 'رفع الحظر' : 'حظر المستخدم'}
                      >
                        <Icon name="block" className="text-[20px]" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
