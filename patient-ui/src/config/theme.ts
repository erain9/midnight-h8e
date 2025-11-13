import { createTheme, alpha } from '@mui/material';

const midnightGrey = alpha('#a8a8a8', 0.7);

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: midnightGrey,
      light: alpha(midnightGrey, 0.5),
      dark: alpha(midnightGrey, 0.9),
    },
    secondary: {
      main: '#8c8c8c',
    },
    background: {
      default: '#0d0d11',
      paper: '#1b1b24',
    },
    text: {
      primary: '#ffffff',
      secondary: '#b0b0b0',
    },
  },
  typography: {
    fontFamily: 'Helvetica',
    allVariants: {
      color: '#ffffff',
    },
  },
});
