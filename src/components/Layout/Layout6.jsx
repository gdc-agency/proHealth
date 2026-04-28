import React from 'react';
import { Outlet } from 'react-router-dom';
import FooterStyle3 from '../Footer/FooterStyle3';
import Header from '../Header';

export default function Layout6() {
  return (
    <>
      <Header
        logoSrc="/images/logo_white.svg"
        variant="cs_white_color cs_color_1"
      />
      <Outlet />
      <FooterStyle3 />
    </>
  );
}
