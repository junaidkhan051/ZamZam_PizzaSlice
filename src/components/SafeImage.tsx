import React, { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';
import { FALLBACK_IMAGES } from '../data/menuData';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackCategory?: 'pizza' | 'burger' | 'shawarma' | 'fries' | 'pasta' | 'chicken' | 'drink' | 'dessert' | 'slices';
  aspectRatio?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackCategory = 'pizza',
  className = '',
  ...props
}) => {
  const categoryFallback =
    FALLBACK_IMAGES[fallbackCategory as keyof typeof FALLBACK_IMAGES] || FALLBACK_IMAGES.pizza;
  const [imgSrc, setImgSrc] = useState<string>(src || categoryFallback);
  const [triedFallback, setTriedFallback] = useState<boolean>(false);
  const [permanentlyFailed, setPermanentlyFailed] = useState<boolean>(false);

  useEffect(() => {
    setImgSrc(src || categoryFallback);
    setTriedFallback(false);
    setPermanentlyFailed(false);
  }, [src, categoryFallback]);

  const handleError = () => {
    if (!triedFallback && imgSrc !== categoryFallback) {
      setTriedFallback(true);
      setImgSrc(categoryFallback);
    } else {
      setPermanentlyFailed(true);
    }
  };

  if (permanentlyFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-amber-100 via-orange-50 to-red-100 text-red-800 ${className}`}
        role="img"
        aria-label={alt || 'Food item'}
      >
        <Utensils className="w-7 h-7 opacity-70 mb-1" />
        <span className="text-[10px] font-semibold tracking-wide uppercase opacity-75 px-2 text-center line-clamp-1">
          {alt || 'Zam Zam'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={alt || 'Food item'}
      onError={handleError}
      loading="lazy"
      referrerPolicy="no-referrer"
      className={className}
      {...props}
    />
  );
};
