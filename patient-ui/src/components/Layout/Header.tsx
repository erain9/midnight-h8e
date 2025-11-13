import React from 'react';
import { AppBar, Box, Typography } from '@mui/material';

export const Header: React.FC = () => (
  <AppBar
    position="static"
    sx={{
      backgroundColor: '#000',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    }}
  >
    <Box sx={{ display: 'flex', px: 6, py: 2, alignItems: 'center', gap: 2 }}>
      <img src="/midnight-logo.png" alt="Midnight logo" height={56} />
      <Typography variant="h6" component="span" color="primary">
        Midnight Patient Records
      </Typography>
    </Box>
  </AppBar>
);
