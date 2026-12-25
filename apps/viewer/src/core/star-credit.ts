export const STARS_CREDIT = {
  text: 'HYG Database v3, David Nash (astronexus)',
  license: 'CC BY-SA 2.5',
  url: 'https://github.com/astronexus/HYG-Database',
  tier: 'A' as const,
};

/** The sky behind the start globe: NASA's Deep Star Maps (2014), credited by name. */
export const SKY_CREDIT = {
  text: 'NASA/Goddard Space Flight Center Scientific Visualization Studio, Deep Star Maps (2014)',
  license: 'NASA imagery, public',
  url: 'https://svs.gsfc.nasa.gov/3895',
  tier: 'A' as const,
};

/** One line: "Stele: HYG Database v3, David Nash (astronexus), CC BY-SA 2.5. Cerul: NASA/GSFC SVS, Deep Star Maps (2014)." */
export const starsLine = (lang: 'ro' | 'en') => `${lang === 'ro' ? 'Stele' : 'Stars'}: ${STARS_CREDIT.text}, ${STARS_CREDIT.license}. ${lang === 'ro' ? 'Cer' : 'The sky'}: ${SKY_CREDIT.text}.`;
