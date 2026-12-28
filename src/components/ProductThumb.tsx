import React, { useState } from 'react';
import {
  Cpu,
  CircuitBoard,
  MemoryStick,
  Monitor,
  HardDrive,
  Zap,
  Box,
  Fan,
  Laptop,
  Keyboard,
  Package,
  Gpu,
} from 'lucide-react';
import { ProductCategory } from '../types';

interface ProductThumbProps {
  src?: string;
  alt: string;
  category: ProductCategory;
  size?: 'sm' | 'md' | 'lg' | 'full';
  className?: string;
}

const CategoryIcon: React.FC<{ category: ProductCategory; className?: string }> = ({
  category,
  className = 'h-5 w-5',
}) => {
  switch (category) {
    case 'CPU':
      return <Cpu className={className} />;
    case 'Mainboard':
      return <CircuitBoard className={className} />;
    case 'RAM':
      return <MemoryStick className={className} />;
    case 'VGA':
      return <Gpu className={className} />;
    case 'SSD/HDD':
      return <HardDrive className={className} />;
    case 'PSU':
      return <Zap className={className} />;
    case 'Case':
      return <Box className={className} />;
    case 'Tản nhiệt':
      return <Fan className={className} />;
    case 'Laptop':
      return <Laptop className={className} />;
    case 'Màn hình':
      return <Monitor className={className} />;
    case 'Gaming Gear':
      return <Keyboard className={className} />;
    default:
      return <Package className={className} />;
  }
};

export const ProductThumb: React.FC<ProductThumbProps> = ({
  src,
  alt,
  category,
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const dimClass =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'md'
        ? 'h-11 w-11'
        : size === 'lg'
          ? 'h-16 w-16'
          : 'h-full w-full';

  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  if (src && !failed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white ${dimClass} ${className}`}
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-500 ${dimClass} ${className}`}
      title={category}
    >
      <CategoryIcon category={category} className={iconSize} />
    </div>
  );
};
