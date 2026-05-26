export type MockupType =
  | 'website-header'
  | 'business-card'
  | 'app-icon'
  | 'social-profile'
  | 'favicon-browser';

export interface MockupResult {
  type: MockupType;
  html: string;
  title: string;
  width: number;
  height: number;
}

const DEFAULT_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

let activeFontStack = DEFAULT_FONT_STACK;

function baseHtml(
  title: string,
  width: number,
  height: number,
  body: string,
  extra = '',
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${title}</title>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:${activeFontStack};width:${width}px;height:${height}px;overflow:hidden;background:#f5f5f7;color:#1d1d1f;-webkit-font-smoothing:antialiased}
${extra}
</style>
</head>
<body>${body}</body>
</html>`;
}

function websiteHeader(
  logoSvg: string,
  brandName: string,
  primaryColor: string,
  secondaryColor: string,
): MockupResult {
  const css = `
nav{display:flex;align-items:center;justify-content:space-between;padding:16px 48px;background:#fff;border-bottom:1px solid #e5e5e7}
.nav-logo{display:flex;align-items:center;gap:12px}
.nav-logo svg{width:36px;height:36px}
.nav-logo span{font-size:18px;font-weight:600;color:#1d1d1f}
.nav-links{display:flex;gap:32px;list-style:none}
.nav-links a{text-decoration:none;font-size:14px;font-weight:500;color:#6e6e73;transition:color .15s}
.nav-links a:hover{color:#1d1d1f}
.hero{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:100px 48px;background:#fff}
.hero h1{font-size:48px;font-weight:700;line-height:1.1;color:#1d1d1f;max-width:720px}
.hero p{margin-top:16px;font-size:18px;color:#6e6e73;max-width:520px;line-height:1.5}
.hero .cta{margin-top:32px;padding:14px 32px;border:none;border-radius:12px;background:${primaryColor};color:#fff;font-size:16px;font-weight:600;cursor:pointer;letter-spacing:.2px}`;

  const body = `
<nav>
  <div class="nav-logo">${logoSvg}<span>${brandName}</span></div>
  <ul class="nav-links">
    <li><a href="#">Features</a></li>
    <li><a href="#">Pricing</a></li>
    <li><a href="#">About</a></li>
  </ul>
</nav>
<section class="hero">
  <h1>Build something extraordinary today</h1>
  <p>A powerful platform that helps you create, manage, and scale your projects with confidence.</p>
  <button class="cta">Get Started</button>
</section>`;

  return {
    type: 'website-header',
    html: baseHtml(`${brandName} – Website Header Mockup`, 1200, 800, body, css),
    title: 'Website Header',
    width: 1200,
    height: 800,
  };
}

function businessCard(
  logoSvg: string,
  brandName: string,
  primaryColor: string,
  secondaryColor: string,
): MockupResult {
  const css = `
body{display:flex;align-items:center;justify-content:center;gap:40px;background:#e8e8ed}
.card{width:380px;height:220px;border-radius:12px;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.08);overflow:hidden;display:flex;flex-direction:column}
.card-front{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:32px}
.card-front svg{width:64px;height:64px}
.card-front .brand{margin-top:14px;font-size:18px;font-weight:600;letter-spacing:1px;color:#1d1d1f}
.card-back{display:flex;flex-direction:column;justify-content:center;height:100%;padding:28px 32px;border-left:4px solid ${primaryColor}}
.card-back .name{font-size:17px;font-weight:700;color:#1d1d1f}
.card-back .title{font-size:12px;color:${primaryColor};font-weight:500;margin-top:2px}
.card-back .details{margin-top:18px;display:flex;flex-direction:column;gap:6px}
.card-back .details span{font-size:12px;color:#6e6e73}`;

  const body = `
<div class="card">
  <div class="card-front">
    ${logoSvg}
    <div class="brand">${brandName}</div>
  </div>
</div>
<div class="card">
  <div class="card-back">
    <div class="name">John Smith</div>
    <div class="title">Creative Director</div>
    <div class="details">
      <span>hello@brand.com</span>
      <span>+1 234 567 890</span>
    </div>
  </div>
</div>`;

  return {
    type: 'business-card',
    html: baseHtml(`${brandName} – Business Card Mockup`, 900, 500, body, css),
    title: 'Business Card',
    width: 900,
    height: 500,
  };
}

function appIcon(
  logoSvg: string,
  brandName: string,
  primaryColor: string,
  secondaryColor: string,
): MockupResult {
  const sizes = [
    { s: 512, r: 112 },
    { s: 192, r: 42 },
    { s: 96, r: 22 },
    { s: 48, r: 11 },
  ];

  const css = `
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;background:#f5f5f7}
h2{font-size:14px;font-weight:600;color:#6e6e73;letter-spacing:.5px;text-transform:uppercase}
.icons{display:flex;align-items:flex-end;gap:28px}
.icon-wrap{display:flex;flex-direction:column;align-items:center;gap:8px}
.icon-box{background:linear-gradient(135deg, ${primaryColor}, ${secondaryColor});display:flex;align-items:center;justify-content:center;box-shadow:0 4px 16px rgba(0,0,0,.12)}
.icon-box svg{width:60%;height:60%;color:#fff}
.icon-label{font-size:11px;color:#86868b}`;

  const icons = sizes
    .map(
      ({ s, r }) =>
        `<div class="icon-wrap"><div class="icon-box" style="width:${s / 3}px;height:${s / 3}px;border-radius:${r / 3}px">${logoSvg}</div><span class="icon-label">${s}px</span></div>`,
    )
    .join('\n');

  const body = `
<h2>${brandName} App Icon</h2>
<div class="icons">${icons}</div>`;

  return {
    type: 'app-icon',
    html: baseHtml(`${brandName} – App Icon Mockup`, 600, 600, body, css),
    title: 'App Icon',
    width: 600,
    height: 600,
  };
}

function socialProfile(
  logoSvg: string,
  brandName: string,
  primaryColor: string,
  secondaryColor: string,
): MockupResult {
  const css = `
body{background:#e8e8ed;display:flex;align-items:center;justify-content:center}
.profile{width:720px;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.08)}
.cover{height:120px;background:linear-gradient(135deg, ${primaryColor}, ${secondaryColor})}
.info{padding:0 32px 28px;position:relative}
.avatar{width:80px;height:80px;border-radius:50%;border:4px solid #fff;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;margin-top:-40px;box-shadow:0 2px 8px rgba(0,0,0,.1)}
.avatar svg{width:52px;height:52px}
.display-name{margin-top:12px;font-size:20px;font-weight:700;color:#1d1d1f}
.handle{font-size:13px;color:#86868b;margin-top:2px}
.bio{margin-top:10px;font-size:14px;color:#6e6e73;line-height:1.5;max-width:480px}
.stats{display:flex;gap:24px;margin-top:16px}
.stats .stat{font-size:13px;color:#86868b}
.stats .stat strong{color:#1d1d1f;font-weight:600}`;

  const body = `
<div class="profile">
  <div class="cover"></div>
  <div class="info">
    <div class="avatar">${logoSvg}</div>
    <div class="display-name">${brandName}</div>
    <div class="handle">@${brandName.toLowerCase().replace(/\s+/g, '')}</div>
    <div class="bio">Creating innovative solutions for modern teams. Design, build, and ship with confidence.</div>
    <div class="stats">
      <div class="stat"><strong>2.4K</strong> followers</div>
      <div class="stat"><strong>128</strong> following</div>
      <div class="stat"><strong>847</strong> posts</div>
    </div>
  </div>
</div>`;

  return {
    type: 'social-profile',
    html: baseHtml(`${brandName} – Social Profile Mockup`, 800, 400, body, css),
    title: 'Social Profile',
    width: 800,
    height: 400,
  };
}

function faviconBrowser(
  logoSvg: string,
  brandName: string,
  primaryColor: string,
  secondaryColor: string,
): MockupResult {
  const css = `
body{display:flex;flex-direction:column;background:#c8c8cc}
.browser{margin:24px auto;width:1140px;border-radius:12px;overflow:hidden;background:#fff;box-shadow:0 8px 40px rgba(0,0,0,.15)}
.title-bar{height:40px;background:#e5e5ea;display:flex;align-items:center;padding:0 14px;gap:8px}
.dot{width:12px;height:12px;border-radius:50%}
.dot-r{background:#ff5f57}.dot-y{background:#febc2e}.dot-g{background:#28c840}
.tabs{display:flex;margin-left:16px;gap:2px;flex:1}
.tab{display:flex;align-items:center;gap:6px;padding:6px 16px;background:#f5f5f7;border-radius:8px 8px 0 0;font-size:12px;color:#1d1d1f;font-weight:500;max-width:200px;white-space:nowrap;overflow:hidden}
.tab svg{width:14px;height:14px;flex-shrink:0}
.tab.active{background:#fff}
.address-bar{height:36px;background:#f5f5f7;display:flex;align-items:center;padding:0 16px;border-bottom:1px solid #e5e5e7}
.url-box{flex:1;height:26px;background:#fff;border-radius:8px;display:flex;align-items:center;padding:0 12px;font-size:12px;color:#86868b}
.page{padding:48px;min-height:480px}
.page-header{display:flex;align-items:center;gap:12px;margin-bottom:32px}
.page-header svg{width:32px;height:32px}
.page-header span{font-size:22px;font-weight:700;color:${primaryColor}}
.page-body{display:flex;gap:40px}
.page-text{flex:1;display:flex;flex-direction:column;gap:12px}
.skel{background:#f0f0f0;border-radius:6px;height:14px}
.skel.w80{width:80%}.skel.w60{width:60%}.skel.w90{width:90%}.skel.w70{width:70%}.skel.w50{width:50%}
.skel.tall{height:200px;width:100%;border-radius:12px}
.aside{width:260px;display:flex;flex-direction:column;gap:12px}`;

  const body = `
<div class="browser">
  <div class="title-bar">
    <span class="dot dot-r"></span><span class="dot dot-y"></span><span class="dot dot-g"></span>
    <div class="tabs">
      <div class="tab active">${logoSvg}<span>${brandName}</span></div>
    </div>
  </div>
  <div class="address-bar">
    <div class="url-box">https://www.${brandName.toLowerCase().replace(/\s+/g, '')}.com</div>
  </div>
  <div class="page">
    <div class="page-header">${logoSvg}<span>${brandName}</span></div>
    <div class="page-body">
      <div class="page-text">
        <div class="skel w90"></div><div class="skel w80"></div><div class="skel w70"></div>
        <div class="skel tall"></div>
        <div class="skel w60"></div><div class="skel w90"></div><div class="skel w50"></div>
      </div>
      <div class="aside">
        <div class="skel w80"></div><div class="skel w60"></div>
        <div class="skel tall"></div>
      </div>
    </div>
  </div>
</div>`;

  return {
    type: 'favicon-browser',
    html: baseHtml(`${brandName} – Favicon Browser Mockup`, 1200, 800, body, css),
    title: 'Favicon Browser',
    width: 1200,
    height: 800,
  };
}

export function generateMockups(
  logoSvg: string,
  brandName: string,
  primaryColor: string,
  secondaryColor?: string,
  fontFamily?: string,
): MockupResult[] {
  activeFontStack = fontFamily
    ? `'${fontFamily}', ${DEFAULT_FONT_STACK}`
    : DEFAULT_FONT_STACK;

  const sec = secondaryColor ?? primaryColor;
  const results = [
    websiteHeader(logoSvg, brandName, primaryColor, sec),
    businessCard(logoSvg, brandName, primaryColor, sec),
    appIcon(logoSvg, brandName, primaryColor, sec),
    socialProfile(logoSvg, brandName, primaryColor, sec),
    faviconBrowser(logoSvg, brandName, primaryColor, sec),
  ];

  activeFontStack = DEFAULT_FONT_STACK;
  return results;
}
