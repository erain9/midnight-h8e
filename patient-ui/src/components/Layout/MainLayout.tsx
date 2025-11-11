import React, { type ReactNode } from 'react';
import { Box } from '@mui/material';
import { Header } from './Header';

type MainLayoutProps = {
  readonly children?: ReactNode;
};

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  return (
    <Box sx={{ minHeight: '100vh', overflow: 'hidden', backgroundColor: 'background.default' }}>
      <Header />
      <Box sx={{ px: { xs: 2, md: 10 }, py: { xs: 4, md: 8 }, position: 'relative' }}>
        <img
          src="/logo-render.png"
          alt="Midnight abstract background"
          height={520}
          style={{ position: 'absolute', zIndex: 1, left: '2vw', top: '8vh', opacity: 0.2 }}
        />
        <Box
          sx={{
            zIndex: 2,
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            maxWidth: '960px',
            margin: '0 auto',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
};
