// 订单管理云函数
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  const { action, orderId, data } = event;

  switch (action) {
    case 'update':
      return await updateOrder(orderId, data);

    case 'getNextPickupNo':
      return await getNextPickupNo();

    case 'getQueueInfo':
      return await getQueueInfo();

    case 'getSales':
      return await getSales(event);

    case 'create':
      return await createOrder(event, openid);

    case 'getPendingCount':
      return await getPendingCount();

    case 'getTempFileURL':
      return await getTempFileURL(event.fileIds);

    default:
      return { success: false, errMsg: 'unknown action' };
  }
};

// 更新订单
async function updateOrder(orderId, data) {
  try {
    await db.collection('orders').doc(orderId).update({ data });
    return { success: true };
  } catch (err) {
    return { success: false, errMsg: err.message };
  }
}

// 获取下一个取餐号（原子操作）
async function getNextPickupNo() {
  try {
    const shopRes = await db.collection('shops').limit(1).get();
    if (shopRes.data.length === 0) {
      return { success: false, errMsg: '店铺不存在' };
    }

    const shopId = shopRes.data[0]._id;
    const currentNo = shopRes.data[0].pickupNoCounter || 0;

    // 计算下一个取餐号（1-999循环）
    let nextNo = currentNo + 1;
    if (nextNo > 999) nextNo = 1;

    // 原子更新计数器
    await db.collection('shops').doc(shopId).update({
      data: { pickupNoCounter: _.inc(1) }
    });

    const pickupNo = nextNo.toString().padStart(3, '0');
    return { success: true, pickupNo };
  } catch (err) {
    return { success: false, errMsg: err.message };
  }
}

// 获取排队信息
async function getQueueInfo() {
  try {
    const res = await db.collection('orders')
      .where({ status: 0 })
      .orderBy('createTime', 'asc')
      .get();
    return { success: true, pendingOrders: res.data };
  } catch (err) {
    return { success: false, errMsg: err.message };
  }
}

// 获取商品销量统计
async function getSales(event) {
  try {
    const { startTime, endTime } = event;
    let query = { status: 1 };

    if (startTime && endTime) {
      query.createTime = _.gte(new Date(startTime)).and(_.lt(new Date(endTime)));
    }

    const res = await db.collection('orders').where(query).get();

    const salesMap = {};
    res.data.forEach(order => {
      (order.items || []).forEach(item => {
        const id = item.productId;
        if (id) {
          salesMap[id] = (salesMap[id] || 0) + item.quantity;
        }
      });
    });
    return { success: true, salesMap };
  } catch (err) {
    return { success: false, errMsg: err.message };
  }
}

// 创建订单（含库存原子扣减）
async function createOrder(event, openid) {
  const { items, totalPrice, discount, discountText, remark, pickupMethod } = event;

  try {
    // 1. 先检查并扣减库存（原子操作）
    const stockErrors = [];
    for (const item of items) {
      const productRes = await db.collection('products').doc(item.productId).get();
      const product = productRes.data;

      // 检查库存（-1表示无限库存）
      if (product.stock !== -1) {
        if (product.stock < item.quantity) {
          stockErrors.push(`${item.name} 库存不足（剩余${product.stock}份）`);
          continue;
        }

        // 原子扣减库存
        const updateRes = await db.collection('products').doc(item.productId).update({
          data: {
            stock: _.inc(-item.quantity),
            sales: _.inc(item.quantity)
          }
        });

        if (updateRes.stats.updated === 0) {
          stockErrors.push(`${item.name} 库存扣减失败`);
        }
      } else {
        // 无限库存只更新销量
        await db.collection('products').doc(item.productId).update({
          data: { sales: _.inc(item.quantity) }
        });
      }
    }

    if (stockErrors.length > 0) {
      return { success: false, errMsg: stockErrors.join('；') };
    }

    // 2. 获取取餐号
    const pickupRes = await getNextPickupNo();
    if (!pickupRes.success) {
      return { success: false, errMsg: '获取取餐号失败' };
    }

    // 3. 生成订单号
    const now = new Date();
    const orderNo = now.getFullYear().toString().slice(-2) +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0') +
      now.getHours().toString().padStart(2, '0') +
      now.getMinutes().toString().padStart(2, '0') +
      now.getSeconds().toString().padStart(2, '0') +
      Math.floor(Math.random() * 1000).toString().padStart(3, '0');

    // 4. 创建订单
    const orderData = {
      orderNo,
      pickupNo: pickupRes.pickupNo,
      customerOpenid: openid,
      items,
      totalPrice,
      discount: discount || 0,
      discountText: discountText || '',
      finalPrice: totalPrice - (discount || 0),
      remark: remark || '',
      pickupMethod: pickupMethod || 'self',
      status: 0,
      payStatus: 0,
      createTime: db.serverDate()
    };

    const result = await db.collection('orders').add({ data: orderData });

    return {
      success: true,
      orderId: result._id,
      orderNo,
      pickupNo: pickupRes.pickupNo
    };
  } catch (err) {
    console.error('创建订单失败:', err);
    return { success: false, errMsg: err.message || '创建订单失败' };
  }
}

// 获取待处理订单数量
async function getPendingCount() {
  try {
    const res = await db.collection('orders').where({ status: 0 }).count();
    return { success: true, count: res.total };
  } catch (err) {
    return { success: false, errMsg: err.message };
  }
}

// 云存储文件转临时链接（绕过权限限制）
async function getTempFileURL(fileIds) {
  if (!fileIds || fileIds.length === 0) {
    return { success: true, fileList: [] };
  }

  try {
    const res = await cloud.getTempFileURL({ fileList: fileIds });
    return { success: true, fileList: res.fileList };
  } catch (err) {
    return { success: false, errMsg: err.message };
  }
}
