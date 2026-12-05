type ClothingColorChipProps = { colorHex?: string };

export default function ClothingColorChip({ colorHex }: ClothingColorChipProps) {
  if (!colorHex || !/^#[\da-f]{6}$/i.test(colorHex)) return <span>미설정</span>;

  return (
    <span
      role="img"
      aria-label={`색상 ${colorHex}`}
      className="inline-block size-5 shrink-0 rounded-full border border-black/15 align-middle"
      style={{ backgroundColor: colorHex }}
    />
  );
}
