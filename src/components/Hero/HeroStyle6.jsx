import React from 'react';

export default function HeroStyle6({
  title,
  subTitle,
  bgUrl,
  videoId = '2MEy18SPIDM',
}) {
  const src = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&loop=1&controls=0&showinfo=0&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&playlist=${videoId}`;
  return (
    <section className="cs_hero cs_style_3 cs_type_1">
      <div
        className="cs_hero_bg cs_bg_filed"
        style={{
          backgroundImage: bgUrl ? `url(${bgUrl})` : undefined,
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          overflow: 'hidden',
        }}
      >
        <iframe
          src={src}
          title="Hero background video"
          frameBorder="0"
          allow="autoplay; encrypted-media"
          allowFullScreen
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: '177.77777778vh',
            height: '56.25vw',
            minHeight: '100%',
            minWidth: '100%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            border: 0,
          }}
        />
      </div>
      <div className="container">
        <div className="cs_hero_text">
          <h1 className="cs_hero_title cs_fs_94 cs_white_color">{title}</h1>
          <p className="cs_hero_subtitle cs_white_color cs_fs_20 m-0">
            {subTitle}
          </p>
        </div>
      </div>
    </section>
  );
}
