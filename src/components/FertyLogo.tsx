import React from 'react';
import { FertyOfficialLogo } from './FertyOfficialLogo';

interface FertyLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  showSlogan?: boolean;
  layout?: 'horizontal' | 'vertical' | 'icon-only';
  inverted?: boolean;
  className?: string;
}

export const FertyLogo: React.FC<FertyLogoProps> = (props) => {
  return <FertyOfficialLogo {...props} />;
};
