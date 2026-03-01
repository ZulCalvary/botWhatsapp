// ============================================
// DYNAMIC WEBSITE IN SINGLE FILE (server.js)
// ============================================

const http = require('http');
const url = require('url');
const querystring = require('querystring');

// ============================================
// DATABASE SIMULATOR (In-Memory)
// ============================================
const db = {
  users: [
    { id: 1, name: 'Budi Santoso', email: 'budi@example.com', role: 'Admin' },
    { id: 2, name: 'Ani Wijaya', email: 'ani@example.com', role: 'User' },
    { id: 3, name: 'Citra Dewi', email: 'citra@example.com', role: 'User' }
  ],
  posts: [
    { id: 1, title: 'Belajar Node.js', content: 'Node.js itu keren banget!', author: 'Budi Santoso', date: '2024-01-15' },
    { id: 2, title: 'Tips Programming', content: 'Rajin-rajin latihan ya...', author: 'Ani Wijaya', date: '2024-01-16' }
  ]
};

// ============================================
// TEMPLATE ENGINE (Simple)
// ============================================
const templates = {
  layout: (title, content, navActive) => `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${title} | NodeJS Dynamic Site</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          color: #333;
        }
        .container { max-width: 1200px; margin: 0 auto; padding: 20px; }
        nav { 
          background: rgba(255,255,255,0.95); 
          padding: 15px 30px; 
          border-radius: 15px; 
          margin-bottom: 30px;
          box-shadow: 0 10px 30px rgba(0,0,0,0.2);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .logo { font-size: 24px; font-weight: bold; color: #667eea; }
        .nav-links { display: flex; gap: 25px; list-style: none; }
        .nav-links a { 
          text-decoration: none; 
          color: #555; 
          font-weight: 600;
          transition: all 0.3s;
          padding: 8px 16px;
          border-radius: 8px;
        }
        .nav-links a:hover, .nav-links a.active { 
          color: #667eea; 
          background: rgba(102, 126, 234, 0.1);
        }
        .card { 
          background: white; 
          border-radius: 20px; 
          padding: 30px; 
          margin-bottom: 25px;
          box-shadow: 0 15px 35px rgba(0,0,0,0.1);
          transition: transform 0.3s;
        }
        .card:hover { transform: translateY(-5px); }
        h1 { color: #667eea; margin-bottom: 20px; font-size: 2.5em; }
        h2 { color: #764ba2; margin-bottom: 15px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 25px; }
        .stat-box { 
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white; 
          padding: 25px; 
          border-radius: 15px; 
          text-align: center;
        }
        .stat-number { font-size: 3em; font-weight: bold; display: block; }
        .btn { 
          display: inline-block; 
          padding: 12px 25px; 
          background: #667eea; 
          color: white; 
          text-decoration: none; 
          border-radius: 8px;
          border: none;
          cursor: pointer;
          font-size: 16px;
          transition: all 0.3s;
        }
        .btn:hover { background: #764ba2; transform: scale(1.05); }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 15px; text-align: left; border-bottom: 1px solid #eee; }
        th { background: #f8f9fa; color: #667eea; font-weight: 600; }
        tr:hover { background: #f8f9fa; }
        .badge { 
          padding: 5px 12px; 
          border-radius: 20px; 
          font-size: 12px; 
          font-weight: bold;
        }
        .badge-admin { background: #ffeaa7; color: #d63031; }
        .badge-user { background: #dfe6e9; color: #2d3436; }
        form { margin-top: 20px; }
        input, textarea { 
          width: 100%; 
          padding: 12px; 
          margin-bottom: 15px; 
          border: 2px solid #e0e0e0;
          border-radius: 8px;
          font-size: 16px;
          transition: border-color 0.3s;
        }
        input:focus, textarea:focus { border-color: #667eea; outline: none; }
        .alert { 
          padding: 15px; 
          border-radius: 10px; 
          margin-bottom: 20px;
          background: #d4edda;
          color: #155724;
          border: 1px solid #c3e6cb;
        }
        footer { 
          text-align: center; 
          padding: 30px; 
          color: rgba(255,255,255,0.8);
          margin-top: 50px;
        }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .animate { animation: fadeIn 0.6s ease-out; }
      </style>
    </head>
    <body>
      <div class="container">
        <nav>
          <div class="logo">🚀 NodeDynamic</div>
          <ul class="nav-links">
            <li><a href="/" class="${navActive === 'home' ? 'active' : ''}">Home</a></li>
            <li><a href="/users" class="${navActive === 'users' ? 'active' : ''}">Users</a></li>
            <li><a href="/posts" class="${navActive === 'posts' ? 'active' : ''}">Posts</a></li>
            <li><a href="/api/data" target="_blank">API</a></li>
          </ul>
        </nav>
        
        <div class="animate">
          ${content}
        </div>
        
        <footer>
          <p>&copy; 2024 NodeJS Dynamic Website. Built with ❤️ in Single File!</p>
        </footer>
      </div>
      
      <script>
        // Client-side interactivity
        document.addEventListener('DOMContentLoaded', function() {
          console.log('🎉 Website loaded dynamically!');
          
          // Add click effects to buttons
          document.querySelectorAll('.btn').forEach(btn => {
            btn.addEventListener('click', function(e) {
              this.style.transform = 'scale(0.95)';
              setTimeout(() => this.style.transform = '', 100);
            });
          });
        });
      </script>
    </body>
    </html>
  `,

  home: () => {
    const content = `
      <div class="card">
        <h1>Selamat Datang! 👋</h1>
        <p style="font-size: 1.2em; line-height: 1.8; color: #666;">
          Ini adalah contoh website dinamis yang dibangun menggunakan <strong>Node.js</strong> 
          dalam satu file saja. Tidak ada file terpisah untuk HTML, CSS, atau JavaScript!
        </p>
        <div style="margin-top: 30px;">
          <a href="/users" class="btn">Lihat Users</a>
          <a href="/posts" class="btn" style="margin-left: 10px; background: #764ba2;">Lihat Posts</a>
        </div>
      </div>
      
      <div class="grid">
        <div class="stat-box">
          <span class="stat-number">${db.users.length}</span>
          <span>Total Users</span>
        </div>
        <div class="stat-box" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
          <span class="stat-number">${db.posts.length}</span>
          <span>Total Posts</span>
        </div>
        <div class="stat-box" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">
          <span class="stat-number">1</span>
          <span>File Server</span>
        </div>
      </div>
    `;
    return templates.layout('Home', content, 'home');
  },

  users: (message = '') => {
    const userRows = db.users.map(user => `
      <tr>
        <td>${user.id}</td>
        <td><strong>${user.name}</strong></td>
        <td>${user.email}</td>
        <td><span class="badge badge-${user.role.toLowerCase()}">${user.role}</span></td>
        <td><a href="/user/${user.id}" class="btn" style="padding: 6px 12px; font-size: 14px;">Detail</a></td>
      </tr>
    `).join('');

    const content = `
      ${message ? `<div class="alert">${message}</div>` : ''}
      <div class="card">
        <h1>👥 Manajemen Users</h1>
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nama</th>
              <th>Email</th>
              <th>Role</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${userRows}
          </tbody>
        </table>
      </div>
      
      <div class="card">
        <h2>Tambah User Baru</h2>
        <form method="POST" action="/users/add">
          <input type="text" name="name" placeholder="Nama Lengkap" required>
          <input type="email" name="email" placeholder="Email Address" required>
          <select name="role" style="width: 100%; padding: 12px; margin-bottom: 15px; border: 2px solid #e0e0e0; border-radius: 8px; font-size: 16px;">
            <option value="User">User</option>
            <option value="Admin">Admin</option>
          </select>
          <button type="submit" class="btn">➕ Tambah User</button>
        </form>
      </div>
    `;
    return templates.layout('Users', content, 'users');
  },

  userDetail: (user) => {
    const userPosts = db.posts.filter(post => post.author === user.name);
    const postsHtml = userPosts.length ? `
      <h3 style="margin-top: 30px;">Posts oleh ${user.name}:</h3>
      <div class="grid" style="margin-top: 15px;">
        ${userPosts.map(post => `
          <div class="card" style="padding: 20px;">
            <h4>${post.title}</h4>
            <p style="color: #666; margin-top: 10px;">${post.content}</p>
          </div>
        `).join('')}
      </div>
    ` : '<p style="margin-top: 20px; color: #666;">Belum ada posts.</p>';

    const content = `
      <div class="card">
        <a href="/users" class="btn" style="margin-bottom: 20px;">← Kembali</a>
        <h1>👤 Profile: ${user.name}</h1>
        <div style="background: #f8f9fa; padding: 25px; border-radius: 15px; margin-top: 20px;">
          <p><strong>ID:</strong> #${user.id}</p>
          <p style="margin-top: 10px;"><strong>Email:</strong> ${user.email}</p>
          <p style="margin-top: 10px;"><strong>Role:</strong> <span class="badge badge-${user.role.toLowerCase()}">${user.role}</span></p>
        </div>
        ${postsHtml}
      </div>
    `;
    return templates.layout(user.name, content, 'users');
  },

  posts: () => {
    const postsHtml = db.posts.map(post => `
      <div class="card">
        <h3>${post.title}</h3>
        <p style="color: #666; margin: 15px 0; line-height: 1.6;">${post.content}</p>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee;">
          <span style="color: #667eea; font-weight: 600;">✍️ ${post.author}</span>
          <span style="color: #999; font-size: 14px;">📅 ${post.date}</span>
        </div>
      </div>
    `).join('');

    const content = `
      <div class="card">
        <h1>📝 Semua Posts</h1>
        <p style="color: #666; margin-top: 10px;">Berikut adalah konten dinamis dari database memory:</p>
      </div>
      <div class="grid">
        ${postsHtml}
      </div>
      <div class="card" style="margin-top: 30px;">
        <h2>Buat Post Baru</h2>
        <form method="POST" action="/posts/add">
          <input type="text" name="title" placeholder="Judul Post" required>
          <textarea name="content" rows="4" placeholder="Isi konten..." required></textarea>
          <select name="author" style="width: 100%; padding: 12px; margin-bottom: 15px; border: 2px solid #e0e0e0; border-radius: 8px; font-size: 16px;">
            ${db.users.map(u => `<option value="${u.name}">${u.name}</option>`).join('')}
          </select>
          <button type="submit" class="btn">🚀 Publish Post</button>
        </form>
      </div>
    `;
    return templates.layout('Posts', content, 'posts');
  },

  notFound: () => {
    const content = `
      <div class="card" style="text-align: center; padding: 60px;">
        <h1 style="font-size: 4em; margin-bottom: 20px;">404</h1>
        <h2>Halaman Tidak Ditemukan</h2>
        <p style="margin: 20px 0; color: #666;">Oops! Sepertinya kamu tersesat...</p>
        <a href="/" class="btn">🏠 Kembali ke Home</a>
      </div>
    `;
    return templates.layout('404 Not Found', content, '');
  }
};

// ============================================
// ROUTER & CONTROLLER
// ============================================
const router = {
  'GET /': () => response(200, templates.home(), 'text/html'),
  
  'GET /users': () => response(200, templates.users(), 'text/html'),
  
  'GET /user/\\d+': (req, res, path) => {
    const id = parseInt(path.split('/')[2]);
    const user = db.users.find(u => u.id === id);
    if (user) {
      return response(200, templates.userDetail(user), 'text/html');
    }
    return response(404, templates.notFound(), 'text/html');
  },
  
  'GET /posts': () => response(200, templates.posts(), 'text/html'),
  
  'GET /api/data': () => response(200, JSON.stringify({
    status: 'success',
    timestamp: new Date().toISOString(),
    data: db
  }), 'application/json'),
  
  'GET /api/users': () => response(200, JSON.stringify(db.users), 'application/json'),
  
  'GET /api/posts': () => response(200, JSON.stringify(db.posts), 'application/json'),
  
  'POST /users/add': async (req, res) => {
    const body = await parseBody(req);
    const newId = Math.max(...db.users.map(u => u.id)) + 1;
    db.users.push({
      id: newId,
      name: body.name,
      email: body.email,
      role: body.role || 'User'
    });
    return response(200, templates.users(`✅ User "${body.name}" berhasil ditambahkan!`), 'text/html');
  },
  
  'POST /posts/add': async (req, res) => {
    const body = await parseBody(req);
    const newPost = {
      id: db.posts.length + 1,
      title: body.title,
      content: body.content,
      author: body.author,
      date: new Date().toISOString().split('T')[0]
    };
    db.posts.push(newPost);
    return response(200, templates.posts(), 'text/html');
  }
};

// ============================================
// HELPER FUNCTIONS
// ============================================
function response(statusCode, body, contentType) {
  return {
    statusCode,
    headers: { 'Content-Type': contentType },
    body
  };
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      resolve(querystring.parse(body));
    });
  });
}

function matchRoute(method, pathname) {
  // Exact match
  const exactKey = `${method} ${pathname}`;
  if (router[exactKey]) return { handler: router[exactKey], params: null };
  
  // Pattern match for dynamic routes like /user/123
  for (const key in router) {
    const [routeMethod, routePath] = key.split(' ');
    if (routeMethod === method) {
      const regex = new RegExp(`^${routePath}$`);
      if (regex.test(pathname)) {
        return { handler: router[key], params: pathname };
      }
    }
  }
  return null;
}

// ============================================
// SERVER CREATION
// ============================================
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  console.log(`[${new Date().toLocaleTimeString()}] ${method} ${pathname}`);

  // CORS headers for API
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  
  if (method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const route = matchRoute(method, pathname);
  
  if (route) {
    try {
      const result = await route.handler(req, res, route.params);
      res.writeHead(result.statusCode, result.headers);
      res.end(result.body);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/html' });
      res.end(`<h1>Server Error</h1><pre>${error.message}</pre>`);
    }
  } else {
    // 404 Handler
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end(templates.notFound());
  }
});

// ============================================
// START SERVER
// ============================================
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`
  🚀 ============================================
     SERVER BERJALAN!
  ================================================
  📍 URL: http://localhost:${PORT}
  📁 File: server.js (Single File Application)
  
  🔗 Available Routes:
     • GET  /           → Home Page
     • GET  /users      → Users List + Form
     • GET  /user/:id   → User Detail
     • GET  /posts      → Posts List + Form
     • GET  /api/data   → Full JSON API
     • POST /users/add  → Add New User
     • POST /posts/add  → Add New Post
  ================================================
  `);
});