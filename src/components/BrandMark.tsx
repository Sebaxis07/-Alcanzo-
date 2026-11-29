interface BrandMarkProps {
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandMark({ subtitle, size = 'md' }: BrandMarkProps) {
  const iconSize =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'lg'
        ? 'w-12 h-12'
        : 'w-10 h-10';

  const titleSize =
    size === 'sm'
      ? 'text-[17px]'
      : size === 'lg'
        ? 'text-[24px]'
        : 'text-[19px]';

  const subSize =
    size === 'lg' ? 'text-xs' : 'text-[11px]';

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      <img
        src="/icons/icono.svg"
        alt="¿Alcanzo?"
        className={`${iconSize} shrink-0 rounded-xl shadow-[0_3px_0_#A3141F]`}
      />
      <div className="min-w-0 leading-none">
        <p
          className={`font-display font-extrabold ${titleSize} tracking-tight text-[#1B2430] leading-none`}
        >
          <span className="text-[#C81927]">¿</span>
          Alcanzo
          <span className="text-[#C81927]">?</span>
        </p>
        {subtitle && (
          <p
            className={`${subSize} font-medium text-[#526071] truncate mt-1 leading-none`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
