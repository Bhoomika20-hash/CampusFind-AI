import React, { useState } from 'react';
import { Package } from 'lucide-react';

interface ItemImageCardProps {
  src?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export const ItemImageCard: React.FC<ItemImageCardProps> = ({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[4/3]',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${aspectClass} w-full bg-gradient-to-br from-[#F7F7FF] via-[#EEF0FF] to-[#E6F8F5] flex flex-col items-center justify-center text-[#4F5D75] border-b border-[#E5E7F2] ${className}`}
      >
        <Package className="w-8 h-8 text-[#6C5CE7]/60 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#4F5D75] px-4 text-center line-clamp-1">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} w-full overflow-hidden bg-[#EEF0FA] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </div>
  );
};
