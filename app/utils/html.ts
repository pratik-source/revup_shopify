export function page(title: string, body: string) {
  return new Response(
    `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      margin: 0;
      padding: 24px;
      line-height: 1.5;
      color: #2c3e50;
      background-color: #f9fafb;
    }
    h1, h2, h3 {
      color: #1a2530;
      font-weight: 600;
      margin-top: 0;
    }
    .revup-container {
      max-width: 960px;
      margin: 0 auto;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 24px;
      background: #fff;
      padding: 24px;
      border-radius: 12px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      border: 1px solid #e5e7eb;
    }
    .top-stats {
      display: flex;
      gap: 32px;
    }
    .stat-card {
      display: flex;
      flex-direction: column;
    }
    .stat-label {
      font-size: 13px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      font-weight: 500;
    }
    .stat-val {
      font-size: 26px;
      font-weight: 700;
      color: #111827;
      margin-top: 4px;
    }
    .stat-val.available {
      color: #008060;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin-top: 16px;
      background: #fff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      border: 1px solid #e5e7eb;
    }
    th, td {
      padding: 14px 16px;
      text-align: left;
      vertical-align: middle;
      border-bottom: 1px solid #f3f4f6;
    }
    th {
      background: #f9fafb;
      font-weight: 600;
      color: #4b5563;
      font-size: 14px;
    }
    tr:last-child td {
      border-bottom: 0;
    }
    input, select {
      display: block;
      margin-top: 6px;
      margin-bottom: 16px;
      max-width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      width: 100%;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      font-size: 15px;
      background: #fff;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    input:focus, select:focus {
      outline: 0;
      border-color: #111827;
      box-shadow: 0 0 0 3px rgba(17,24,39,0.05);
    }
    label {
      font-weight: 500;
      font-size: 14px;
      color: #374151;
      display: block;
    }
    button, .button {
      background: #111827;
      border: 1px solid #111827;
      border-radius: 6px;
      color: #fff;
      cursor: pointer;
      display: inline-block;
      padding: 10px 20px;
      text-decoration: none;
      font-weight: 500;
      font-size: 15px;
      transition: all 0.2s;
      text-align: center;
      line-height: 1.2;
    }
    button:hover, .button:hover {
      background: #1f2937;
      border-color: #1f2937;
    }
    button.secondary, .button.secondary {
      background: #fff;
      border: 1px solid #d1d5db;
      color: #374151;
    }
    button.secondary:hover, .button.secondary:hover {
      background: #f9fafb;
      border-color: #c5c7cb;
    }
    .muted {
      color: #6b7280;
      font-size: 14px;
    }
    .revup-nav {
      display: flex;
      gap: 8px;
      margin-bottom: 24px;
      border-bottom: 1px solid #e5e7eb;
      padding-bottom: 12px;
    }
    .revup-nav a {
      color: #4b5563;
      padding: 8px 16px;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 500;
      font-size: 15px;
      transition: all 0.2s;
    }
    .revup-nav a:hover {
      background: #f3f4f6;
      color: #111827;
    }
    .revup-nav a.active {
      background: #111827;
      color: #fff;
    }
    .modal {
      background: rgba(17, 24, 39, 0.6);
      backdrop-filter: blur(4px);
      bottom: 0;
      display: none;
      left: 0;
      padding: 20px;
      position: fixed;
      right: 0;
      top: 0;
      z-index: 9999;
    }
    .modal:target {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .panel {
      background: #fff;
      border-radius: 12px;
      max-width: 480px;
      padding: 32px;
      position: relative;
      width: 100%;
      box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
      border: 1px solid #e5e7eb;
    }
    .panel h3 {
      margin-bottom: 16px;
      font-size: 20px;
    }
    .panel .close-btn {
      position: absolute;
      top: 20px;
      right: 20px;
      background: none;
      border: none;
      font-size: 24px;
      cursor: pointer;
      color: #9ca3af;
      padding: 0;
      line-height: 1;
    }
    .panel .close-btn:hover {
      color: #374151;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .bank-form-card {
      background: #fff;
      border-radius: 12px;
      padding: 24px;
      border: 1px solid #e5e7eb;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      margin-bottom: 24px;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 500;
    }
    .badge.success {
      background: #e8f5e9;
      color: #2e7d32;
    }
    .badge.attention {
      background: #fff3e0;
      color: #ef6c00;
    }
  </style>
</head>
<body>
  <div class="revup-container">
    ${body}
  </div>
</body>
</html>`,
    { headers: { "Content-Type": "text/html" } }
  );
}

export function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
