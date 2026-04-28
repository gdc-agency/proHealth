import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export default function HeroStyle7({
  titlePrefix,
  rotatingWords = [],
  subTitle,
  btnText,
  btnUrl,
  imgUrl,
  funfactList,
}) {
  const [wordIndex, setWordIndex] = useState(0);

  useEffect(() => {
    if (!rotatingWords.length) return undefined;
    const id = setInterval(() => {
      setWordIndex(i => (i + 1) % rotatingWords.length);
    }, 2500);
    return () => clearInterval(id);
  }, [rotatingWords.length]);

  return (
    <section className="cs_hero cs_style_2 cs_type_1">
      <div className="container">
        <div className="cs_hero_text">
          <h1 className="cs_hero_title cs_white_color cs_fs_84">
            {titlePrefix}{' '}
            <span className="cd-headline slide cs_accent_color">
              <span className="cd-words-wrapper">
                <b className="is-visible">
                  {rotatingWords[wordIndex] || ''}
                </b>
              </span>
            </span>
          </h1>
          <div className="cs_hero_text_in">
            <div className="cs_hero_btn cs_white_color">
              <Link to={btnUrl} className="cs_text_btn">
                {btnText}
              </Link>
            </div>
            <p className="cs_hero_subtitle cs_white_color">{subTitle}</p>
          </div>
        </div>
      </div>
      <div className="cs_hero_img">
        <img src={imgUrl} alt="Hero" />
      </div>
      <div className="container">
        <div className="row">
          <div className="col-lg-10 offset-lg-1">
            {funfactList?.length > 0 && (
              <div className="cs_hero_funfact text-center">
                {funfactList.map((item, index) => (
                  <div className="cs_hero_funfact_col" key={index}>
                    <h3 className="cs_white_color cs_fs_72">{item.number}</h3>
                    <p className="cs_white_color mb-0">{item.title}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
