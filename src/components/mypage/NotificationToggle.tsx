import notificationOff from '@/assets/images/mypage/notification-off.svg';
import notificationOn from '@/assets/images/mypage/notification-on.svg';

type NotificationToggleProps = {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
};

export default function NotificationToggle({
  checked,
  onChange,
  disabled,
}: NotificationToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-label="오늘의 코디 추천 알림"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex h-11 w-[52px] shrink-0 items-center rounded-full disabled:opacity-50"
    >
      <img src={checked ? notificationOn : notificationOff} alt="" width={52} height={32} />
    </button>
  );
}
