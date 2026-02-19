// 公共工具函数

/**
 * 格式化日期
 * @param {Date|number} date 日期对象或时间戳
 * @param {string} format 格式，默认 'M/D HH:mm'
 */
function formatDate(date, format = 'M/D HH:mm') {
  if (!date) return '';
  const d = typeof date === 'number' ? new Date(date) : new Date(date);
  if (isNaN(d.getTime())) return '';

  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hour = d.getHours().toString().padStart(2, '0');
  const minute = d.getMinutes().toString().padStart(2, '0');
  const second = d.getSeconds().toString().padStart(2, '0');

  return format
    .replace('YYYY', year)
    .replace('M', month)
    .replace('D', day)
    .replace('HH', hour)
    .replace('mm', minute)
    .replace('ss', second);
}

/**
 * 生成订单号
 * @param {string} prefix 前缀
 */
function generateOrderNo(prefix = '') {
  const now = new Date();
  const dateStr = now.getFullYear().toString().slice(-2) +
    (now.getMonth() + 1).toString().padStart(2, '0') +
    now.getDate().toString().padStart(2, '0') +
    now.getHours().toString().padStart(2, '0') +
    now.getMinutes().toString().padStart(2, '0') +
    now.getSeconds().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return prefix + dateStr + random;
}

/**
 * 防抖函数
 * @param {Function} fn 要执行的函数
 * @param {number} delay 延迟时间
 */
function debounce(fn, delay = 300) {
  let timer = null;
  return function (...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      fn.apply(this, args);
      timer = null;
    }, delay);
  };
}

/**
 * 节流函数
 * @param {Function} fn 要执行的函数
 * @param {number} interval 间隔时间
 */
function throttle(fn, interval = 300) {
  let lastTime = 0;
  return function (...args) {
    const now = Date.now();
    if (now - lastTime >= interval) {
      fn.apply(this, args);
      lastTime = now;
    }
  };
}

/**
 * 简单hash函数（用于密码，配合云函数使用）
 * @param {string} str 要hash的字符串
 */
function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

/**
 * 云存储文件ID批量转临时链接（通过云函数绕过权限限制）
 * @param {Object} obj 包含云存储ID的对象
 * @param {Array} fields 需要转换的字段名数组
 */
async function convertCloudFiles(obj, fields) {
  if (!obj) return obj;

  const fileIds = [];
  fields.forEach(field => {
    if (obj[field] && obj[field].startsWith('cloud://')) {
      fileIds.push(obj[field]);
    }
  });

  if (fileIds.length === 0) return obj;

  try {
    // 通过云函数转链
    const res = await wx.cloud.callFunction({
      name: 'order',
      data: {
        action: 'getTempFileURL',
        fileIds: fileIds
      }
    });

    if (res.result && res.result.success) {
      const urlMap = {};
      res.result.fileList.forEach(item => {
        if (item.tempFileURL) {
          urlMap[item.fileID] = item.tempFileURL;
        }
      });

      fields.forEach(field => {
        if (urlMap[obj[field]]) {
          obj[field] = urlMap[obj[field]];
        }
      });
    }
  } catch (e) {
    console.error('转换云存储链接失败', e);
  }

  return obj;
}

/**
 * 批量转换商品图片（通过云函数绕过权限限制）
 * @param {Array} products 商品数组
 */
async function convertProductImages(products) {
  if (!products || products.length === 0) return products;

  const fileIds = [];
  products.forEach(p => {
    if (p.image && p.image.startsWith('cloud://')) {
      fileIds.push(p.image);
    }
  });

  if (fileIds.length === 0) return products;

  try {
    // 通过云函数转链
    const res = await wx.cloud.callFunction({
      name: 'order',
      data: {
        action: 'getTempFileURL',
        fileIds: fileIds
      }
    });

    if (res.result && res.result.success) {
      const urlMap = {};
      res.result.fileList.forEach(item => {
        if (item.tempFileURL) {
          urlMap[item.fileID] = item.tempFileURL;
        }
      });

      products.forEach(p => {
        if (urlMap[p.image]) {
          p.image = urlMap[p.image];
        }
      });
    }
  } catch (e) {
    console.error('转换商品图片失败', e);
  }

  return products;
}

/**
 * 显示确认对话框
 * @param {string} content 内容
 * @param {string} title 标题
 */
function confirm(content, title = '提示') {
  return new Promise((resolve, reject) => {
    wx.showModal({
      title,
      content,
      success: res => {
        if (res.confirm) resolve(true);
        else reject(false);
      },
      fail: reject
    });
  });
}

/**
 * 显示加载中
 * @param {string} title 提示文字
 */
function showLoading(title = '加载中...') {
  wx.showLoading({ title, mask: true });
}

/**
 * 隐藏加载中
 */
function hideLoading() {
  wx.hideLoading();
}

/**
 * 显示成功提示
 * @param {string} title 提示文字
 */
function showSuccess(title) {
  wx.showToast({ title, icon: 'success' });
}

/**
 * 显示错误提示
 * @param {string} title 提示文字
 */
function showError(title) {
  wx.showToast({ title, icon: 'none' });
}

module.exports = {
  formatDate,
  generateOrderNo,
  debounce,
  throttle,
  simpleHash,
  convertCloudFiles,
  convertProductImages,
  confirm,
  showLoading,
  hideLoading,
  showSuccess,
  showError
};
