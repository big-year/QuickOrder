// 认证云函数 - 处理密码验证和加密
const cloud = require('wx-server-sdk');
const crypto = require('crypto');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

// 密码加密
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

// 生成盐值
function generateSalt() {
  return crypto.randomBytes(32).toString('hex');
}

// 验证密码
function verifyPassword(password, hash, salt) {
  const inputHash = hashPassword(password, salt);
  return inputHash === hash;
}

exports.main = async (event, context) => {
  const { action, password, shopName } = event;
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  try {
    switch (action) {
      // 验证老板密码
      case 'verify': {
        const shopRes = await db.collection('shops').limit(1).get();
        if (shopRes.data.length === 0) {
          return { success: false, message: '店铺不存在' };
        }

        const shop = shopRes.data[0];

        // 检查是否是创建者
        if (shop.ownerOpenid && shop.ownerOpenid !== openid) {
          return { success: false, message: '只有创建店铺的微信号才能绑定老板后台' };
        }

        // 验证密码
        const isValid = verifyPassword(password, shop.passwordHash, shop.passwordSalt);
        if (!isValid) {
          return { success: false, message: '密码错误' };
        }

        // 绑定openid
        await db.collection('shops').doc(shop._id).update({
          data: { ownerOpenid: openid }
        });

        return { success: true, message: '验证成功' };
      }

      // 创建店铺
      case 'createShop': {
        if (!shopName || !password) {
          return { success: false, message: '店铺名称和密码不能为空' };
        }

        // 检查是否已有店铺
        const existRes = await db.collection('shops').limit(1).get();
        if (existRes.data.length > 0) {
          return { success: false, message: '店铺已存在' };
        }

        // 加密密码
        const salt = generateSalt();
        const hash = hashPassword(password, salt);

        // 创建店铺
        const result = await db.collection('shops').add({
          data: {
            name: shopName,
            passwordHash: hash,
            passwordSalt: salt,
            ownerOpenid: openid,
            isOpen: true,
            createTime: db.serverDate()
          }
        });

        return { success: true, shopId: result._id };
      }

      // 修改密码
      case 'changePassword': {
        const { oldPassword, newPassword } = event;

        const shopRes = await db.collection('shops').where({
          ownerOpenid: openid
        }).limit(1).get();

        if (shopRes.data.length === 0) {
          return { success: false, message: '无权限' };
        }

        const shop = shopRes.data[0];

        // 验证旧密码
        const isValid = verifyPassword(oldPassword, shop.passwordHash, shop.passwordSalt);
        if (!isValid) {
          return { success: false, message: '原密码错误' };
        }

        // 生成新密码
        const newSalt = generateSalt();
        const newHash = hashPassword(newPassword, newSalt);

        await db.collection('shops').doc(shop._id).update({
          data: {
            passwordHash: newHash,
            passwordSalt: newSalt
          }
        });

        return { success: true, message: '密码修改成功' };
      }

      // 检查店铺状态（不返回敏感信息）
      case 'checkShop': {
        const shopRes = await db.collection('shops').limit(1).get();
        if (shopRes.data.length === 0) {
          return { success: true, hasShop: false };
        }

        const shop = shopRes.data[0];
        const isOwner = shop.ownerOpenid === openid;

        return {
          success: true,
          hasShop: true,
          isOwner,
          shopName: shop.name
        };
      }

      default:
        return { success: false, message: '未知操作' };
    }
  } catch (err) {
    console.error('auth error:', err);
    return { success: false, message: err.message || '操作失败' };
  }
};
