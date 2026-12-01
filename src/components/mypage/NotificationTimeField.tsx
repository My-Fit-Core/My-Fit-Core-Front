import Icon from '@/components/common/Icon';

type NotificationTimeFieldProps = {
  value: string;
  disabled: boolean;
  onOpen: () => void;
};

function formatNotificationTime(value: string): string {
  const [hour, minute] = value.split(':').map(Number);
  return `${hour < 12 ? '오전' : '오후'} ${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function NotificationTimeField({
  value,
  disabled,
  onOpen,
}: NotificationTimeFieldProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onOpen}
      aria-label={`알림 수신 시간 ${formatNotificationTime(value)} 선택`}
      className="flex h-[52px] w-full items-center justify-between gap-2 rounded-[12px] border border-green bg-green/10 px-[15px] text-left text-body2-ko text-black disabled:cursor-not-allowed disabled:border-gray/45 disabled:bg-gray/15 disabled:text-black/60"
    >
      <span>{disabled ? '비활성화' : formatNotificationTime(value)}</span>
      {!disabled && <Icon name="prev" size={24} className="shrink-0 -rotate-90 text-black/60" />}
    </button>
  );
}
