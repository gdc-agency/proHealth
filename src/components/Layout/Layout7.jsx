import React from 'react';
import { Outlet } from 'react-router-dom';
import FooterStyle4 from '../Footer/FooterStyle4';
import Header from '../Header';

export default function Layout7() {
  return (
    <>
      <Header
        logoSrc="/images/logo.svg"
        variant="cs_heading_color cs_color_2"
        actionBtnText="Book Now"
        actionBtnUrl="/appointments"
      />
      <Outlet />
      <FooterStyle4 />
    </>
  );
}
