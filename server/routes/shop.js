import express from 'express';
import Product from '../models/Product.js';
import Cart from '../models/Cart.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Seed mock products if empty
const seedProducts = async () => {
  try {
    const count = await Product.countDocuments();
    if (count === 0) {
      const mockProducts = [
        {
          name: 'Chatly Premium Badge',
          price: 199,
          description: 'A shiny gold badge displayed on your profile. Show your friends you are an early supporter!',
          category: 'Premium Features',
          images: ['https://images.unsplash.com/photo-1578632767115-351597cf2477?w=500'],
          stock: 100,
          rating: 4.8,
          reviews: [],
        },
        {
          name: 'Classic Leather Notebook',
          price: 499,
          description: 'High-quality bound leather journal with thick cream lined sheets. Perfect for noting down secrets.',
          category: 'Accessories',
          images: ['https://images.unsplash.com/photo-1544816155-12df9643f363?w=500'],
          stock: 25,
          rating: 4.5,
          reviews: [],
        },
        {
          name: 'Wireless Noise-Cancelling Earbuds',
          price: 1499,
          description: 'Clear audio with rich bass and modern active noise cancellation. Great for crystal-clear voice calling.',
          category: 'Electronics',
          images: ['https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=500'],
          stock: 12,
          rating: 4.2,
          reviews: [],
        },
        {
          name: 'Stainless Steel Water Bottle',
          price: 349,
          description: 'Double-walled insulated flask keeping your drinks hot for 12 hours or cold for 24 hours. Eco-friendly.',
          category: 'Lifestyle',
          images: ['https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=500'],
          stock: 5, // low stock testing
          rating: 4.6,
          reviews: [],
        },
      ];
      await Product.insertMany(mockProducts);
      console.log('Mock products seeded successfully!');
    }
  } catch (err) {
    console.error('Error seeding products:', err);
  }
};

// Trigger seeder
seedProducts();

// @desc    Get products list
// @route   GET /api/shop/products
// @access  Private
router.get('/products', protect, async (req, res) => {
  const { category, search, sort } = req.query;
  let query = {};

  if (category) {
    query.category = category;
  }

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  try {
    let apiQuery = Product.find(query);

    if (sort === 'price_asc') {
      apiQuery = apiQuery.sort({ price: 1 });
    } else if (sort === 'price_desc') {
      apiQuery = apiQuery.sort({ price: -1 });
    } else if (sort === 'newest') {
      apiQuery = apiQuery.sort({ createdAt: -1 });
    } else if (sort === 'rating') {
      apiQuery = apiQuery.sort({ rating: -1 });
    }

    const products = await apiQuery;
    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving products' });
  }
});

// @desc    Get product details
// @route   GET /api/shop/products/:productId
// @access  Private
router.get('/products/:productId', protect, async (req, res) => {
  try {
    const product = await Product.findById(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json(product);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving product' });
  }
});

// @desc    Add review to product
// @route   POST /api/shop/products/:productId/review
// @access  Private
router.post('/products/:productId/review', protect, async (req, res) => {
  const { rating, text } = req.body;

  if (!rating || !text) {
    return res.status(400).json({ message: 'Rating and text are required' });
  }

  try {
    const product = await Product.findById(req.params.productId);

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const review = {
      user: req.user._id,
      name: req.user.name,
      rating: Number(rating),
      text,
    };

    product.reviews.push(review);
    
    // Recalculate average rating
    const totalRating = product.reviews.reduce((acc, item) => item.rating + acc, 0);
    product.rating = totalRating / product.reviews.length;

    await product.save();
    res.status(201).json(product);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error posting review' });
  }
});

// @desc    Get user cart
// @route   GET /api/shop/cart
// @access  Private
router.get('/cart', protect, async (req, res) => {
  try {
    let cart = await Cart.findOne({ user: req.user._id }).populate('items.product');

    if (!cart) {
      cart = await Cart.create({ user: req.user._id, items: [] });
    }

    res.json(cart);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving cart' });
  }
});

// @desc    Add/Update item in cart
// @route   POST /api/shop/cart
// @access  Private
router.post('/cart', protect, async (req, res) => {
  const { productId, quantity } = req.body;
  const qty = Number(quantity) || 1;

  try {
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = await Cart.create({ user: req.user._id, items: [] });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (product.stock < qty) {
      return res.status(400).json({ message: `Insufficient stock. Only ${product.stock} left.` });
    }

    const itemIndex = cart.items.findIndex((item) => item.product.toString() === productId);

    if (itemIndex > -1) {
      // Item exists, update quantity
      cart.items[itemIndex].quantity = qty;
    } else {
      // Add new item
      cart.items.push({ product: productId, quantity: qty });
    }

    await cart.save();
    const populatedCart = await cart.populate('items.product');
    res.json(populatedCart);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating cart' });
  }
});

// @desc    Remove item from cart
// @route   DELETE /api/shop/cart/:productId
// @access  Private
router.delete('/cart/:productId', protect, async (req, res) => {
  try {
    let cart = await Cart.findOne({ user: req.user._id });

    if (cart) {
      cart.items = cart.items.filter((item) => item.product.toString() !== req.params.productId);
      await cart.save();
      const populatedCart = await cart.populate('items.product');
      res.json(populatedCart);
    } else {
      res.status(404).json({ message: 'Cart not found' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error removing item' });
  }
});

// @desc    Checkout cart using wallet sandbox
// @route   POST /api/shop/checkout
// @access  Private
router.post('/checkout', protect, async (req, res) => {
  const { address } = req.body;

  if (!address) {
    return res.status(400).json({ message: 'Address is required for delivery' });
  }

  try {
    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty' });
    }

    // Verify stock and calculate total amount
    let totalAmount = 0;
    const orderItems = [];

    for (const item of cart.items) {
      const product = item.product;
      
      if (product.stock < item.quantity) {
        return res.status(400).json({
          message: `Insufficient stock for product "${product.name}". Only ${product.stock} available.`,
        });
      }

      totalAmount += product.price * item.quantity;
      orderItems.push({
        product: product._id,
        quantity: item.quantity,
        price: product.price,
      });
    }

    // Decrement stock levels for products
    for (const item of cart.items) {
      const product = await Product.findById(item.product._id);
      product.stock -= item.quantity;
      await product.save();
    }

    // Create Order record
    const order = await Order.create({
      user: req.user._id,
      items: orderItems,
      totalAmount,
      address,
      paymentId: `pay_shop_${Math.round(Math.random() * 1e12)}`,
      status: 'Placed',
    });

    // Clear cart
    cart.items = [];
    await cart.save();

    res.status(201).json({
      message: 'Order placed successfully!',
      order,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error during checkout' });
  }
});

// @desc    Get user orders
// @route   GET /api/shop/orders
// @access  Private
router.get('/orders', protect, async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('items.product')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error retrieving orders' });
  }
});

// @desc    Update order status (Admin panel or client simulation)
// @route   PUT /api/shop/orders/:orderId/status
// @access  Private
router.put('/orders/:orderId/status', protect, async (req, res) => {
  const { status } = req.body;

  if (!['Placed', 'Packed', 'Shipped', 'Delivered'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status update option' });
  }

  try {
    const order = await Order.findByIdAndUpdate(
      req.params.orderId,
      { status },
      { new: true }
    ).populate('items.product');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    res.json(order);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating order' });
  }
});

export default router;
