// ============================================================
// 1. إعداد الاتصال بقاعدة بيانات Firebase
// ============================================================
const firebaseConfig = {
    databaseURL: "https://issam-4c87d-default-rtdb.firebaseio.com"
};

try {
    firebase.initializeApp(firebaseConfig);
    console.log('✅ تم تهيئة Firebase بنجاح');
} catch (e) {
    console.error('❌ خطأ في تهيئة Firebase:', e);
}

const db = firebase.database();

// ============================================================
// 2. البيانات الافتراضية والذاكرة المؤقتة للتطبيق
// ============================================================
const DEFAULT_PRODUCTS = [
    { name: 'خبز طازج', price: 1.00, desc: 'رغيف خبز بلدي', img: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=200' },
    { name: 'حليب طبيعي', price: 2.50, desc: 'حليب طازج 1 لتر', img: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=200' },
    { name: 'بيض مزارع', price: 3.00, desc: 'طبق 12 حبة', img: 'https://images.unsplash.com/photo-1516467508483-a7212febe31a?w=200' },
    { name: 'زيت زيتون', price: 8.50, desc: 'بكر ممتاز 500 مل', img: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=200' }
];

let allProducts = [];
let cart = [];

// ============================================================
// 3. دوال رسم واجهة العرض (UI Render Functions)
// ============================================================
function renderCustomerProducts(products) {
    const container = document.getElementById('productsContainer');
    container.innerHTML = '';
    
    if (!products || products.length === 0) {
        container.innerHTML = '<p style="color:#64748b; text-align:center; grid-column: span 2;">⚠️ لا توجد منتجات حالياً.</p>';
        return;
    }

    products.forEach(p => {
        const card = document.createElement('div');
        card.className = 'product-card';
        card.innerHTML = `
            <img src="${p.img || 'https://via.placeholder.com/150'}" alt="${p.name}">
            <h3>${p.name}</h3>
            <div class="price">${Number(p.price).toFixed(2)} د.ل</div>
            <div class="desc">${p.desc || ''}</div>
            <button class="btn-add" onclick="addToCart('${p.id}')">+ أضف للسلة</button>
        `;
        container.appendChild(card);
    });
}

function renderAdminProducts(products) {
    const container = document.getElementById('adminProductsContainer');
    container.innerHTML = '';

    if (!products || products.length === 0) {
        container.innerHTML = '<p style="color:#64748b; text-align:center;">⚠️ لا توجد منتجات مسجلة.</p>';
        return;
    }

    products.forEach(p => {
        const div = document.createElement('div');
        div.className = 'admin-product-item';
        div.innerHTML = `
            <div class="admin-product-row">
                <input type="text" class="admin-name" value="${p.name}" placeholder="الاسم">
                <input type="number" class="admin-price" value="${p.price}" step="0.5" placeholder="السعر">
            </div>
            <div class="admin-product-row">
                <input type="text" class="admin-desc" value="${p.desc || ''}" placeholder="الوصف">
                <input type="text" class="admin-img" value="${p.img || ''}" placeholder="رابط الصورة">
            </div>
            <div class="admin-btns">
                <button class="btn-save" onclick="updateProduct('${p.id}', this)">حفظ</button>
                <button class="btn-delete" onclick="deleteProduct('${p.id}')">حذف</button>
            </div>
        `;
        container.appendChild(div);
    });
}

// ============================================================
// 4. ربط الميكانيزم وجلب البيانات اللحظية من Firebase
// ============================================================
function initApp() {
    // جلب المنتجات بشكل متزامن Realtime
    db.ref('products').on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            allProducts = Object.keys(data).map(key => ({ id: key, ...data[key] }));
        } else {
            // إذا كانت القاعدة فارغة، ندرج المنتجات الافتراضية تلقائياً
            seedDefaults();
            return;
        }
        renderCustomerProducts(allProducts);
        if (document.getElementById('admin-page').classList.contains('active')) {
            renderAdminProducts(allProducts);
        }
    }, (error) => {
        console.error('خطأ في جلب البيانات:', error);
        // التفعيل المحلي كبديل عند انقطاع الاتصال
        allProducts = DEFAULT_PRODUCTS.map((p, i) => ({ id: 'local-' + i, ...p }));
        renderCustomerProducts(allProducts);
    });

    // الاستماع الفوري للطلبات الجديدة (لصالح لوحة العامل)
    db.ref('orders').on('child_added', (snapshot) => {
        appendOrder('delivery-orders', snapshot.val());
    });
}

function seedDefaults() {
    const updates = {};
    DEFAULT_PRODUCTS.forEach(p => {
        const key = db.ref('products').push().key;
        updates[key] = p;
    });
    db.ref('products').update(updates);
}

// ============================================================
// 5. ميكانيزم السلة (Cart Management)
// ============================================================
function addToCart(productId) {
    const item = cart.find(i => i.productId === productId);
    if (item) {
        item.quantity += 1;
    } else {
        cart.push({ productId, quantity: 1 });
    }
    updateCartUI();
}

function removeFromCart(productId) {
    const index = cart.findIndex(i => i.productId === productId);
    if (index > -1) {
        cart[index].quantity -= 1;
        if (cart[index].quantity <= 0) cart.splice(index, 1);
    }
    updateCartUI();
}

function updateCartUI() {
    const totalCount = cart.reduce((sum, i) => sum + i.quantity, 0);
    document.getElementById('cartCount').textContent = totalCount;
    document.getElementById('cartCountModal').textContent = `${totalCount} عناصر`;

    const container = document.getElementById('cartItems');
    container.innerHTML = '';

    if (cart.length === 0) {
        container.innerHTML = '<p style="color:#64748b; text-align:center; padding: 20px;">السلة فارغة حالياً</p>';
        document.getElementById('cartTotal').textContent = 'المجموع: 0.00 د.ل';
        return;
    }

    let totalPrice = 0;
    cart.forEach(item => {
        const product = allProducts.find(p => p.id === item.productId);
        if (!product) return;
        const subtotal = product.price * item.quantity;
        totalPrice += subtotal;

        const div = document.createElement('div');
        div.className = 'cart-item';
        div.innerHTML = `
            <span>${product.name} (${item.quantity})</span>
            <div style="display: flex; align-items: center; gap: 8px;">
                <span>${subtotal.toFixed(2)} د.ل</span>
                <div class="cart-item-btns">
                    <button onclick="removeFromCart('${product.id}')">-</button>
                    <button onclick="addToCart('${product.id}')">+</button>
                </div>
            </div>
        `;
        container.appendChild(div);
    });

    document.getElementById('cartTotal').textContent = `المجموع الكلي: ${totalPrice.toFixed(2)} د.ل`;
}

function toggleCart() {
    document.getElementById('cartModal').classList.toggle('show');
    updateCartUI();
}

// ============================================================
// 6. ميكانيزم الموقع الجغرافي GPS
// ============================================================
function getLocation() {
    const btn = document.getElementById('locateBtn');
    if (!navigator.geolocation) {
        alert('المتصفح لا يدعم تحديد الموقع.');
        return;
    }

    btn.textContent = '⏳ جاري تحديد الموقع بدقة...';
    btn.disabled = true;

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;

            document.getElementById('custLat').value = lat;
            document.getElementById('custLng').value = lng;
            document.getElementById('latDisplay').textContent = `خط العرض: ${lat.toFixed(4)}`;
            document.getElementById('lngDisplay').textContent = `خط الطول: ${lng.toFixed(4)}`;
            document.getElementById('custAddress').value = `إحداثيات جغرافية (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

            btn.textContent = '📍 تم تحديد الموقع بنجاح';
            btn.disabled = false;
        },
        (error) => {
            alert('تعذر تحديد موقعك. يرجى تفعيل إذن الموقع من المتصفح.');
            btn.textContent = '📍 تحديد موقعي الحالي (GPS)';
            btn.disabled = false;
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
}

// ============================================================
// 7. إرسال الطلب لقاعدة البيانات
// ============================================================
function submitOrder() {
    const name = document.getElementById('custName').value.trim();
    const phone = document.getElementById('custPhone').value.trim();
    const address = document.getElementById('custAddress').value.trim();
    const lat = document.getElementById('custLat').value;
    const lng = document.getElementById('custLng').value;

    if (!name || !phone) {
        alert('الرجاء إدخال الاسم ورقم الهاتف الأساسي.');
        return;
    }
    if (cart.length === 0) {
        alert('السلة فارغة، أضف منتجات قبل إرسال الطلب.');
        return;
    }

    const orderItems = cart.map(item => {
        const p = allProducts.find(prod => prod.id === item.productId);
        return { name: p.name, price: p.price, quantity: item.quantity };
    });

    const totalAmount = cart.reduce((sum, item) => {
        const p = allProducts.find(prod => prod.id === item.productId);
        return sum + (p.price * item.quantity);
    }, 0);

    const orderData = {
        customer: { name, phone, address: address || 'بدون عنوان', lat: lat || null, lng: lng || null },
        items: orderItems,
        total: totalAmount,
        timestamp: Date.now()
    };

    db.ref('orders').push(orderData).then(() => {
        alert('🎉 تم إرسال طلبك بنجاح! سيتم التواصل معك قريباً.');
        cart = [];
        updateCartUI();
        document.getElementById('custName').value = '';
        document.getElementById('custPhone').value = '';
        document.getElementById('custAddress').value = '';
        document.getElementById('cartModal').classList.remove('show');
    }).catch(err => {
        alert('حدث خطأ أثناء الإرسال: ' + err.message);
    });
}

// ============================================================
// 8. عمليات المدير (Admin Panel Actions)
// ============================================================
function updateProduct(id, btn) {
    const parent = btn.closest('.admin-product-item');
    const name = parent.querySelector('.admin-name').value.trim();
    const price = parseFloat(parent.querySelector('.admin-price').value);
    const desc = parent.querySelector('.admin-desc').value.trim();
    const img = parent.querySelector('.admin-img').value.trim();

    if (!name || isNaN(price)) {
        alert('الرجاء التأكد من صحة الاسم والسعر.');
        return;
    }

    db.ref('products/' + id).update({ name, price, desc, img }).then(() => {
        alert('✅ تم الحفظ بنجاح');
    });
}

function deleteProduct(id) {
    if (confirm('هل أنت متأكد من حذف هذا المنتج نهائياً؟')) {
        db.ref('products/' + id).remove();
    }
}

function addNewProduct() {
    const name = document.getElementById('newProdName').value.trim();
    const price = parseFloat(document.getElementById('newProdPrice').value);
    const desc = document.getElementById('newProdDesc').value.trim();
    const img = document.getElementById('newProdImg').value.trim();

    if (!name || isNaN(price)) {
        alert('يرجى كتابة اسم المنتج والسعر على الأقل.');
        return;
    }

    db.ref('products').push({ name, price, desc, img }).then(() => {
        alert('✅ تمت الإضافة بنجاح');
        document.getElementById('newProdName').value = '';
        document.getElementById('newProdPrice').value = '';
        document.getElementById('newProdDesc').value = '';
        document.getElementById('newProdImg').value = '';
    });
}

// عرض الطلبات للعامل
function appendOrder(containerId, order) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const dateStr = new Date(order.timestamp).toLocaleTimeString('ar-EG');
    let itemsHtml = order.items.map(i => `<div>• ${i.name} (×${i.quantity}) - ${i.price} د.ل</div>`).join('');
    
    let mapHtml = '';
    if (order.customer.lat && order.customer.lng) {
        mapHtml = `<a class="map-link" href="https://maps.google.com/?q=${order.customer.lat},${order.customer.lng}" target="_blank">🗺️ عرض الموقع على الخريطة</a>`;
    }

    const card = document.createElement('div');
    card.className = 'order-card';
    card.innerHTML = `
        <div class="order-header">
            <span>👤 ${order.customer.name}</span>
            <span>📞 ${order.customer.phone}</span>
        </div>
        <div>العنوان: ${order.customer.address}</div>
        <div class="order-products">
            <strong>المنتجات المطلوبة:</strong>
            ${itemsHtml}
            <div style="margin-top: 4px; font-weight: 700; color: #2563eb;">الإجمالي: ${order.total.toFixed(2)} د.ل</div>
        </div>
        ${mapHtml}
        <div style="font-size: 10px; color: #94a3b8; margin-top: 4px; text-align: left;">${dateStr}</div>
    `;
    container.prepend(card);
}

// ============================================================
// 9. التنقل المخفي بين اللوحات (Admin & Delivery Shortcuts)
// ============================================================
let logoClicks = 0;
document.getElementById('mainLogo').addEventListener('click', () => {
    logoClicks++;
    setTimeout(() => { logoClicks = 0; }, 800);
    if (logoClicks === 3) {
        const pass = prompt('🔑 أدخل كلمة مرور لوحة التحكم (المدير):');
        if (pass === '2') {
            showPage('admin-page');
            renderAdminProducts(allProducts);
        } else if (pass !== null) {
            alert('كلمة المرور غير صحيحة.');
        }
    }
});

let bodyClicks = 0;
document.body.addEventListener('click', (e) => {
    if (['BUTTON', 'INPUT'].includes(e.target.tagName) || e.target.closest('.logo')) return;
    bodyClicks++;
    setTimeout(() => { bodyClicks = 0; }, 1000);
    if (bodyClicks === 5) {
        const pass = prompt('🔑 أدخل كلمة مرور لوحة التوصيل (العامل):');
        if (pass === '1') {
            showPage('delivery-page');
        } else if (pass !== null) {
            alert('كلمة المرور غير صحيحة.');
        }
    }
});

function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
    document.getElementById('cartModal').classList.remove('show');
}

// التشغيل الفوري عند تحميل المستند
initApp();
updateCartUI();