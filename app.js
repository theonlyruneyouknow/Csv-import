// app.js
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const passport = require('./config/passport');
const flash = require('connect-flash');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const multer = require('multer');

// Import routes
const purchaseOrderRoutes = require('./routes/purchaseOrders');
const organicVendorRoutes = require('./routes/organicVendors');
const vendorRoutes = require('./routes/vendors');
const enhancedVendorRoutes = require('./routes/enhancedVendors');
const taskRoutes = require('./routes/tasks');
const authRoutes = require('./routes/auth');
const receivingRoutes = require('./routes/receiving');
const emailTemplateRoutes = require('./routes/emailTemplates');
const trackingRoutes = require('./routes/tracking'); // NEW: Self-managed tracking
const shipmentRoutes = require('./routes/shipments'); // NEW: Shipment management
const formRoutes = require('./routes/forms'); // NEW: Dynamic forms management
const excelFileRoutes = require('./routes/excelFiles'); // NEW: SharePoint Excel integration
const foodRoutes = require('./routes/food');
const householdRoutes = require('./routes/household');
const storyRoutes = require('./routes/story');
const medicineRoutes = require('./routes/medicine');
const bulletinRoutes = require('./routes/bulletin');
const hymnRoutes = require('./routes/hymns');
const ebmRoutes = require('./routes/ebm');
const groceryRoutes = require('./routes/grocery');
const harvestRoutes = require('./routes/harvest');
const greatestjoyRoutes = require('./routes/greatestjoy');
const greatestjoyOAuthRoutes = require('./routes/greatestjoy-oauth');
const familycirclesRoutes = require('./routes/familycircles');
const announcementRoutes = require('./routes/announcements');
const mailRoutes = require('./routes/mail');
const reportConfigRoutes = require('./routes/reportConfigs'); // NEW: Saved report configurations
const musicboxRoutes = require('./routes/musicbox'); // NEW: Music and video library

// Import authentication middleware
const { ensureAuthenticated, ensureApproved, logPageView } = require('./middleware/auth');

console.log('🔄 Loading dropship routes...');
const dropshipRoutes = require('./routes/dropship');
console.log('✅ Dropship routes loaded successfully');

console.log('🔄 Loading dropship test routes...');
const dropshipTestRoutes = require('./routes/dropship-test');
console.log('✅ Dropship test routes loaded successfully');

console.log('🔄 Loading seed catalog routes...');
const seedCatalogRoutes = require('./routes/seedCatalog');
console.log('✅ Seed catalog routes loaded successfully');

console.log('🔄 Loading Wild West Seed catalog routes...');
const wildwestCatalogRoutes = require('./routes/wildwestCatalog');
console.log('✅ Wild West Seed catalog routes loaded successfully');

console.log('🔄 Loading dropshipment tracking routes...');
const dropshipmentRoutes = require('./routes/dropshipments');
console.log('✅ Dropshipment tracking routes loaded successfully');

console.log('🔄 Loading Seed Home Import Partnership routes...');
const SeedPartner = require('./models/SeedPartner'); // Register model
const seedPartnerRoutes = require('./routes/seedPartners');
console.log('✅ Seed Home Import Partnership routes loaded successfully');

console.log('🔄 Loading US Seed Partnership routes...');
const USSeedPartner = require('./models/USSeedPartner'); // Register model  
const usSeedPartnerRoutes = require('./routes/usSeedPartners');
console.log('✅ US Seed Partnership routes loaded successfully');

console.log('🔄 Loading Staged Partners routes...');
const StagedPartner = require('./models/StagedPartner'); // Register model
const stagedPartnerRoutes = require('./routes/stagedPartners');
console.log('✅ Staged Partners routes loaded successfully');

const app = express();

// URGENT DEBUG: Add test routes IMMEDIATELY after Express app creation
console.log('🚨 Adding EMERGENCY test routes before ANY middleware...');

// VERY FIRST MIDDLEWARE - Catch ALL requests
app.use((req, res, next) => {
    console.log(`🔴 FIRST MIDDLEWARE: ${req.method} ${req.url} from ${req.ip}`);
    next();
});

app.get('/emergency-test', (req, res) => {
    console.log('🚨 EMERGENCY TEST ROUTE HIT!');
    res.send('<h1 style="color: green;">EMERGENCY TEST WORKS!</h1><p>This proves basic routing works</p><a href="/">Back to home</a>');
});

// Emergency PO11322 status check route
app.get('/check-po11322', async (req, res) => {
    console.log('🔍 Emergency PO11322 check route hit!');
    try {
        const PurchaseOrder = require('./models/PurchaseOrder');
        const LineItem = require('./models/LineItem');

        const po = await PurchaseOrder.findOne({ poNumber: 'PO11322' });
        if (!po) {
            console.log('❌ PO11322 not found');
            return res.json({ found: false, message: 'PO11322 not found' });
        }

        console.log(`📋 Found PO11322: isHidden=${po.isHidden}, reason=${po.hiddenReason}`);

        const lineItems = await LineItem.find({ poNumber: 'PO11322' });
        const hiddenLineItems = lineItems.filter(item => item.isHidden);

        const result = {
            found: true,
            poNumber: po.poNumber,
            vendor: po.vendor,
            isHidden: po.isHidden,
            hiddenReason: po.hiddenReason,
            hiddenBy: po.hiddenBy,
            hiddenDate: po.hiddenDate,
            lineItemsTotal: lineItems.length,
            lineItemsHidden: hiddenLineItems.length
        };

        console.log('🔍 PO11322 result:', result);
        res.json(result);
    } catch (error) {
        console.error('❌ Emergency PO check error:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/emergency-food', (req, res) => {
    console.log('🚨 EMERGENCY FOOD ROUTE HIT!');
    try {
        const mockUser = { username: 'emergency-test', firstName: 'Emergency', lastName: 'Test' };
        res.render('food-dashboard', {
            user: mockUser,
            stats: {
                foodItems: 0,
                recipes: 0,
                mealPlans: 0,
                pantryItems: 0,
                expiringSoon: 0,
                lowStock: 0
            }
        });
    } catch (error) {
        res.send('<h1>Food Dashboard Error:</h1><pre>' + error.message + '</pre>');
    }
});

// EMERGENCY: All Food module routes unprotected
app.get('/food/shopping/new', (req, res) => {
    console.log('🚨 /food/shopping/new accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('shopping-new', { user: mockUser });
});

app.get('/food/shopping', (req, res) => {
    console.log('🚨 /food/shopping accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('shopping-list', { user: mockUser });
});

app.get('/food/recipes/new', (req, res) => {
    console.log('🚨 /food/recipes/new accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('recipe-new', { user: mockUser });
});

app.get('/food/recipes', (req, res) => {
    console.log('🚨 /food/recipes accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('recipes-list', { user: mockUser });
});

app.get('/food/meal-plans/new', (req, res) => {
    console.log('🚨 /food/meal-plans/new accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('meal-plan-new', { user: mockUser });
});

app.get('/food/meal-plans', (req, res) => {
    console.log('🚨 /food/meal-plans accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('meal-plans-list', { user: mockUser });
});

app.get('/food/pantry/add', (req, res) => {
    console.log('🚨 /food/pantry/add accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('pantry-add', { user: mockUser });
});

app.get('/food/pantry', (req, res) => {
    console.log('🚨 /food/pantry accessed');
    const mockUser = { username: 'test', firstName: 'Test', lastName: 'User' };
    res.render('pantry-list', { user: mockUser });
});

// Configure multer for recipe image uploads
const recipeStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = path.join(__dirname, 'public', 'uploads', 'recipes');
        // Create directory if it doesn't exist
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'recipe-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const recipeUpload = multer({
    storage: recipeStorage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: function (req, file, cb) {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only image files (JPEG, PNG, GIF) are allowed!'));
        }
    }
});

// Recipe API Routes
app.post('/api/recipes', recipeUpload.single('image'), async (req, res) => {
    try {
        console.log('📝 Creating new recipe...');
        console.log('Body:', req.body);
        console.log('File:', req.file);

        const Recipe = require('./models/Recipe');

        // Parse JSON fields
        const ingredients = req.body.ingredients ? JSON.parse(req.body.ingredients) : [];
        const instructions = req.body.instructions ? JSON.parse(req.body.instructions) : [];
        const tags = req.body.tags ? JSON.parse(req.body.tags) : [];

        // Prepare image URL
        let imageUrl = req.body.imageUrl || '';
        if (req.file) {
            imageUrl = '/uploads/recipes/' + req.file.filename;
        }

        // Create recipe object
        const recipeData = {
            title: req.body.title,
            description: req.body.description || '',
            category: req.body.category || 'Other',
            cuisine: req.body.cuisine || '',
            difficulty: req.body.difficulty || 'Medium',
            servings: parseInt(req.body.servings) || 4,
            prepTime: parseInt(req.body.prepTime) || 0,
            cookTime: parseInt(req.body.cookTime) || 0,
            source: req.body.source || '',
            tags: tags,
            imageUrl: imageUrl,
            notes: req.body.notes || '',
            isFavorite: req.body.isFavorite === 'true',
            isPublic: req.body.isPublic === 'true',
            // For now, we'll store ingredients as plain text strings
            // In the future, these could be linked to FoodItem objects
            ingredients: ingredients.map((ing, index) => ({
                name: ing,
                order: index + 1
            })),
            instructions: instructions,
            nutritionInfo: {
                calories: parseInt(req.body.calories) || 0,
                protein: parseInt(req.body.protein) || 0,
                carbs: parseInt(req.body.carbs) || 0,
                fat: parseInt(req.body.fat) || 0
            },
            // Use mock user for now - in production, use req.user._id
            createdBy: new mongoose.Types.ObjectId()
        };

        const recipe = new Recipe(recipeData);
        await recipe.save();

        console.log('✅ Recipe created successfully:', recipe._id);
        res.json({
            success: true,
            message: 'Recipe created successfully!',
            recipeId: recipe._id
        });

    } catch (error) {
        console.error('❌ Error creating recipe:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Error creating recipe'
        });
    }
});

// Get all recipes
app.get('/api/recipes', async (req, res) => {
    try {
        const Recipe = require('./models/Recipe');
        const recipes = await Recipe.find().sort({ createdAt: -1 });
        res.json({ success: true, recipes });
    } catch (error) {
        console.error('❌ Error fetching recipes:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching recipes'
        });
    }
});

// Get single recipe
app.get('/api/recipes/:id', async (req, res) => {
    try {
        const Recipe = require('./models/Recipe');
        const recipe = await Recipe.findById(req.params.id);

        if (!recipe) {
            return res.status(404).json({
                success: false,
                message: 'Recipe not found'
            });
        }

        res.json({ success: true, recipe });
    } catch (error) {
        console.error('❌ Error fetching recipe:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching recipe'
        });
    }
});

// Update recipe
app.put('/api/recipes/:id', recipeUpload.single('image'), async (req, res) => {
    try {
        const Recipe = require('./models/Recipe');
        const recipe = await Recipe.findById(req.params.id);

        if (!recipe) {
            return res.status(404).json({
                success: false,
                message: 'Recipe not found'
            });
        }

        // Parse JSON fields
        const ingredients = req.body.ingredients ? JSON.parse(req.body.ingredients) : recipe.ingredients;
        const instructions = req.body.instructions ? JSON.parse(req.body.instructions) : recipe.instructions;
        const tags = req.body.tags ? JSON.parse(req.body.tags) : recipe.tags;

        // Handle image update
        let imageUrl = recipe.imageUrl;
        if (req.file) {
            imageUrl = '/uploads/recipes/' + req.file.filename;
        } else if (req.body.imageUrl) {
            imageUrl = req.body.imageUrl;
        }

        // Update recipe fields
        Object.assign(recipe, {
            title: req.body.title || recipe.title,
            description: req.body.description || recipe.description,
            category: req.body.category || recipe.category,
            cuisine: req.body.cuisine || recipe.cuisine,
            difficulty: req.body.difficulty || recipe.difficulty,
            servings: parseInt(req.body.servings) || recipe.servings,
            prepTime: parseInt(req.body.prepTime) || recipe.prepTime,
            cookTime: parseInt(req.body.cookTime) || recipe.cookTime,
            source: req.body.source || recipe.source,
            tags: tags,
            imageUrl: imageUrl,
            notes: req.body.notes || recipe.notes,
            isFavorite: req.body.isFavorite === 'true',
            isPublic: req.body.isPublic === 'true',
            ingredients: ingredients.map((ing, index) => ({
                name: ing,
                order: index + 1
            })),
            instructions: instructions,
            nutritionInfo: {
                calories: parseInt(req.body.calories) || recipe.nutritionInfo.calories,
                protein: parseInt(req.body.protein) || recipe.nutritionInfo.protein,
                carbs: parseInt(req.body.carbs) || recipe.nutritionInfo.carbs,
                fat: parseInt(req.body.fat) || recipe.nutritionInfo.fat
            }
        });

        await recipe.save();

        console.log('✅ Recipe updated successfully:', recipe._id);
        res.json({
            success: true,
            message: 'Recipe updated successfully!',
            recipe
        });

    } catch (error) {
        console.error('❌ Error updating recipe:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Error updating recipe'
        });
    }
});

// Delete recipe
app.delete('/api/recipes/:id', async (req, res) => {
    try {
        const Recipe = require('./models/Recipe');
        const recipe = await Recipe.findByIdAndDelete(req.params.id);

        if (!recipe) {
            return res.status(404).json({
                success: false,
                message: 'Recipe not found'
            });
        }

        // Delete associated image file if it exists
        if (recipe.imageUrl && recipe.imageUrl.startsWith('/uploads/')) {
            const imagePath = path.join(__dirname, 'public', recipe.imageUrl);
            if (fs.existsSync(imagePath)) {
                fs.unlinkSync(imagePath);
            }
        }

        console.log('✅ Recipe deleted successfully:', recipe._id);
        res.json({
            success: true,
            message: 'Recipe deleted successfully!'
        });

    } catch (error) {
        console.error('❌ Error deleting recipe:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting recipe'
        });
    }
});

// Connect to MongoDB with proper error handling
const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/csv-import-test';
console.log('🔄 Connecting to MongoDB...');

mongoose.connect(mongoURI)
    .then(() => {
        console.log('✅ Connected to MongoDB successfully');

        // Initialize default email templates
        const EmailTemplate = require('./models/EmailTemplate');
        EmailTemplate.createDefaultTemplates()
            .then(() => console.log('✅ Email templates initialized'))
            .catch(err => console.error('⚠️ Error initializing email templates:', err));

        // Schedule announcement cleanup
        setupAnnouncementCleanup();
    })
    .catch((error) => {
        console.error('❌ MongoDB connection error:', error.message);
        console.error('💡 Please check your MONGODB_URI in .env file');
        process.exit(1);
    });

// Setup automatic announcement cleanup
function setupAnnouncementCleanup() {
    const Announcement = require('./models/Announcement');

    // Clean up expired announcements immediately on startup
    console.log('🧹 Running initial announcement cleanup...');
    Announcement.cleanupExpired()
        .then(result => {
            if (result.deletedCount > 0) {
                console.log(`✅ Cleaned up ${result.deletedCount} expired announcements`);
            }
        })
        .catch(error => {
            console.error('❌ Error during initial announcement cleanup:', error);
        });

    // Schedule daily cleanup at midnight
    const scheduleNextCleanup = () => {
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(0, 0, 0, 0); // Set to midnight

        const timeUntilMidnight = tomorrow.getTime() - now.getTime();

        console.log(`⏰ Next announcement cleanup scheduled for ${tomorrow.toLocaleString()}`);

        setTimeout(() => {
            console.log('🧹 Running scheduled announcement cleanup...');
            Announcement.cleanupExpired()
                .then(result => {
                    if (result.deletedCount > 0) {
                        console.log(`✅ Cleaned up ${result.deletedCount} expired announcements`);
                    }
                })
                .catch(error => {
                    console.error('❌ Error during scheduled announcement cleanup:', error);
                });

            // Schedule next cleanup for tomorrow
            scheduleNextCleanup();
        }, timeUntilMidnight);
    };

    scheduleNextCleanup();
}

// Handle MongoDB connection events
mongoose.connection.on('error', (error) => {
    console.error('❌ MongoDB connection error:', error);
});

mongoose.connection.on('disconnected', () => {
    console.log('⚠️ MongoDB disconnected');
});

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-secret-key-change-this-in-production',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: mongoURI,
        touchAfter: 24 * 3600 // lazy session update
    }),
    cookie: {
        secure: false, // Set to true in production with HTTPS
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Middleware - increase limit for inventory data imports
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.set('view engine', 'ejs');
app.set('views', __dirname + '/views'); // Set the views directory explicitly

// Disable view caching in development to ensure template changes are picked up
if (process.env.NODE_ENV !== 'production') {
    app.set('view cache', false);
}

// Flash messages
app.use(flash());

// Passport middleware
app.use(passport.initialize());
app.use(passport.session());

// Make user available in all templates
app.use((req, res, next) => {
    res.locals.user = req.user || null;
    res.locals.isAuthenticated = req.isAuthenticated();
    next();
});

// Debug middleware to log all requests
app.use((req, res, next) => {
    console.log(`📨 ${req.method} ${req.path}${req.user ? ` (${req.user.username})` : ' (anonymous)'}`);
    next();
});

// Simple test endpoint
app.get('/test-api', (req, res) => {
    console.log('🧪 Test API hit!');
    res.json({ message: 'Test API working', timestamp: new Date() });
});

// Serve hymn data as static JavaScript
app.get('/hymn-data.js', (req, res) => {
    console.log('📋 Serving hymn data');
    res.sendFile(__dirname + '/views/hymn-data.js');
});

// Unprotected hymn search API - must be before authentication middleware
app.get('/api/hymns/search', async (req, res) => {
    try {
        const Hymn = require('./models/Hymn');
        const { q } = req.query;
        console.log('🎵 Unprotected hymn search:', q);

        if (!q) {
            console.log('🎵 No query provided, returning empty array');
            return res.json([]);
        }

        let hymns = [];

        if (!isNaN(q)) {
            const number = parseInt(q);
            console.log('🎵 Searching by number:', number);
            hymns = await Hymn.find({ number: number }).limit(10);
        } else {
            console.log('🎵 Searching by title:', q);
            hymns = await Hymn.find({
                title: { $regex: q, $options: 'i' }
            }).limit(10);
        }

        console.log('🎵 Found hymns:', hymns.length);
        if (hymns.length > 0) {
            console.log('🎵 First hymn:', hymns[0]);
        }
        res.json(hymns);
    } catch (error) {
        console.error('❌ Error in unprotected hymn search:', error);
        res.status(500).json({ error: 'Error searching hymns' });
    }
});

// Page view logging middleware
app.use(logPageView);

// Routes
app.use('/auth', authRoutes);

// Handle favicon requests - serve seed emoji as SVG
app.get('/favicon.ico', (req, res) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <text y="75" font-size="75">🌱</text>
    </svg>`;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(svg);
});

// DEBUG: Simple test routes - place early to avoid middleware conflicts
console.log('🔄 Adding early test routes...');

app.get('/simple-test', (req, res) => {
    console.log('📨 /simple-test accessed successfully!');
    res.send('<h1>Simple test route works!</h1><p><a href="/">Back to home</a></p>');
});

app.get('/food-debug', (req, res) => {
    console.log('📨 /food-debug accessed successfully!');
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('food-dashboard', {
        user: mockUser,
        stats: {
            foodItems: 0,
            recipes: 0,
            mealPlans: 0,
            pantryItems: 0,
            expiringSoon: 0,
            lowStock: 0
        }
    });
});

// Temporary test user creation route
app.get('/create-test-user', async (req, res) => {
    try {
        const User = require('./models/User');
        const bcrypt = require('bcryptjs');

        // Check if test user already exists
        let testUser = await User.findOne({ username: 'tuser' });

        if (testUser) {
            // Update existing user to ensure it's approved
            testUser.status = 'approved';
            testUser.role = 'admin';
            await testUser.save();

            return res.json({
                success: true,
                message: 'Test user already exists and has been updated',
                user: {
                    username: testUser.username,
                    email: testUser.email,
                    role: testUser.role,
                    status: testUser.status
                }
            });
        }

        // Hash the password
        const hashedPassword = await bcrypt.hash('tpass123', 10);

        // Create new test user
        testUser = new User({
            username: 'tuser',
            email: 'tuser@test.com',
            password: hashedPassword,
            firstName: 'Test',
            lastName: 'User',
            role: 'admin',
            status: 'approved',
            permissions: {
                viewDashboard: true,
                editLineItems: true,
                deleteLineItems: true,
                managePurchaseOrders: true,
                manageNotes: true,
                manageTasks: true,
                manageUsers: true,
                viewReports: true,
                systemSettings: true
            }
        });

        await testUser.save();

        res.json({
            success: true,
            message: 'Test user created successfully!',
            credentials: {
                username: 'tuser',
                password: 'tpass123'
            },
            user: {
                username: testUser.username,
                email: testUser.email,
                role: testUser.role,
                status: testUser.status
            }
        });

    } catch (error) {
        console.error('Error creating test user:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Temporary unprotected Food dashboard test route
app.get('/food-test-dashboard', async (req, res) => {
    try {
        const FoodItem = require('./models/FoodItem');
        const Recipe = require('./models/Recipe');
        const MealPlan = require('./models/MealPlan');

        // Create a mock user for testing
        const mockUser = {
            username: 'test-user',
            firstName: 'Test',
            lastName: 'User'
        };

        // Get basic stats for the dashboard
        const stats = {
            foodItems: await FoodItem.countDocuments(),
            recipes: await Recipe.countDocuments(),
            mealPlans: await MealPlan.countDocuments(),
            pantryItems: await FoodItem.countDocuments({ quantity: { $gt: 0 } }),
            expiringSoon: await FoodItem.countDocuments({
                expirationDate: {
                    $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days from now
                }
            }),
            lowStock: await FoodItem.countDocuments({
                quantity: { $lt: 5, $gt: 0 }
            })
        };

        res.render('food-dashboard', {
            user: mockUser,
            stats: stats
        });
    } catch (error) {
        console.error('Error loading food dashboard:', error);
        res.status(500).send('Error loading dashboard: ' + error.message);
    }
});

// Completely unprotected Food test routes
console.log('🔄 Registering unprotected Food test routes...');

// Simple test route
app.get('/test-route', (req, res) => {
    console.log('📨 Simple test route accessed');
    res.send('Test route works!');
});

app.get('/food-test-simple', (req, res) => {
    console.log('📨 GET /food-test-simple accessed');
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('food-dashboard', {
        user: mockUser,
        stats: {
            foodItems: 0,
            recipes: 0,
            mealPlans: 0,
            pantryItems: 0,
            expiringSoon: 0,
            lowStock: 0
        }
    });
});

app.get('/food-test-shopping-new', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('shopping-new', { user: mockUser });
});

app.get('/food-test-shopping-list', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('shopping-list', { user: mockUser });
});

app.get('/food-test-recipes-new', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('recipe-new', { user: mockUser });
});

app.get('/food-test-recipes-list', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('recipes-list', { user: mockUser });
});

app.get('/food-test-pantry-add', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('pantry-add', { user: mockUser });
});

app.get('/food-test-pantry-list', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('pantry-list', { user: mockUser });
});

app.get('/food-test-meal-plans-new', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('meal-plan-new', { user: mockUser });
});

app.get('/food-test-meal-plans-list', (req, res) => {
    const mockUser = { username: 'test-user', firstName: 'Test', lastName: 'User' };
    res.render('meal-plans-list', { user: mockUser });
});

// Protected routes - require authentication and approval

// TEMPORARY: Test route without authentication for debugging upload
app.use('/test-upload', purchaseOrderRoutes);

// Public API endpoints (require API key but not login) - MUST be before authenticated routes
// Public endpoint to download the latest auto-generated Excel file
app.get('/purchase-orders/download/latest-excel', (req, res) => {
    try {
        if (!fs.existsSync(EXCEL_CACHE_FILE)) {
            return res.status(404).send('Excel file not yet generated. Please try again in a few moments.');
        }

        const stats = fs.statSync(EXCEL_CACHE_FILE);
        const timestamp = new Date(stats.mtime).toLocaleString();

        // Read file into buffer and send directly (better for Excel Power Query)
        const fileBuffer = fs.readFileSync(EXCEL_CACHE_FILE);

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=purchase-orders-latest.xlsx');
        res.setHeader('Content-Length', fileBuffer.length);
        res.setHeader('X-Generated-At', timestamp);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Access-Control-Allow-Origin', '*');

        res.send(fileBuffer);

        console.log(`📥 Excel file downloaded (${Math.round(fileBuffer.length / 1024)} KB, last updated: ${timestamp})`);
    } catch (error) {
        console.error('Error serving Excel file:', error);
        res.status(500).send('Error serving Excel file: ' + error.message);
    }
});

// Dynamic endpoint for auto-generated reports (must come before static routes)
app.get('/purchase-orders/reports/:reportSlug', async (req, res) => {
    try {
        // Check if this is a static report first
        const staticReports = ['unreceived-items', 'waiting-for-approval'];
        if (staticReports.includes(req.params.reportSlug)) {
            return; // Let the specific handlers below handle it
        }

        const AutoReport = require('./models/AutoReport');
        const urlPath = `/purchase-orders/reports/${req.params.reportSlug}`;
        const autoReport = await AutoReport.findOne({ urlPath, isActive: true });

        if (!autoReport) {
            return res.status(404).send('Report not found or inactive.');
        }

        const cacheFilePath = path.join(EXCEL_CACHE_DIR, autoReport.cacheFileName);

        if (!fs.existsSync(cacheFilePath)) {
            return res.status(404).send('Report file not yet generated. Please try again in a few moments.');
        }

        const stats = fs.statSync(cacheFilePath);
        const timestamp = new Date(stats.mtime).toLocaleString();
        const fileBuffer = fs.readFileSync(cacheFilePath);

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${autoReport.cacheFileName}"`);
        res.setHeader('Content-Length', fileBuffer.length);
        res.setHeader('X-Generated-At', timestamp);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Access-Control-Allow-Origin', '*');

        res.send(fileBuffer);
        console.log(`📥 Auto-report downloaded: ${autoReport.name} (${Math.round(fileBuffer.length / 1024)} KB, updated: ${timestamp})`);
    } catch (error) {
        console.error('Error serving auto-report:', error);
        // Continue to next handler if this fails
    }
});

// Public endpoint for Unreceived Items Report
app.get('/purchase-orders/reports/unreceived-items', (req, res) => {
    try {
        if (!fs.existsSync(UNRECEIVED_CACHE_FILE)) {
            return res.status(404).send('Unreceived Items report not yet generated. Please try again in a few moments.');
        }

        const stats = fs.statSync(UNRECEIVED_CACHE_FILE);
        const timestamp = new Date(stats.mtime).toLocaleString();
        const fileBuffer = fs.readFileSync(UNRECEIVED_CACHE_FILE);

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=unreceived-items-report.xlsx');
        res.setHeader('Content-Length', fileBuffer.length);
        res.setHeader('X-Generated-At', timestamp);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Access-Control-Allow-Origin', '*');

        res.send(fileBuffer);
        console.log(`📥 Unreceived Items report downloaded (${Math.round(fileBuffer.length / 1024)} KB, updated: ${timestamp})`);
    } catch (error) {
        console.error('Error serving Unreceived Items report:', error);
        res.status(500).send('Error serving report: ' + error.message);
    }
});

// Public endpoint for Waiting for Approval Report
app.get('/purchase-orders/reports/waiting-for-approval', (req, res) => {
    try {
        if (!fs.existsSync(WAITING_APPROVAL_CACHE_FILE)) {
            return res.status(404).send('Waiting for Approval report not yet generated. Please try again in a few moments.');
        }

        const stats = fs.statSync(WAITING_APPROVAL_CACHE_FILE);
        const timestamp = new Date(stats.mtime).toLocaleString();
        const fileBuffer = fs.readFileSync(WAITING_APPROVAL_CACHE_FILE);

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=waiting-for-approval-report.xlsx');
        res.setHeader('Content-Length', fileBuffer.length);
        res.setHeader('X-Generated-At', timestamp);
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Access-Control-Allow-Origin', '*');

        res.send(fileBuffer);
        console.log(`📥 Waiting for Approval report downloaded (${Math.round(fileBuffer.length / 1024)} KB, updated: ${timestamp})`);
    } catch (error) {
        console.error('Error serving Waiting for Approval report:', error);
        res.status(500).send('Error serving report: ' + error.message);
    }
});

app.get('/purchase-orders/export/csv-data', async (req, res) => {
    const apiKey = req.query.key;
    const validApiKey = process.env.EXCEL_API_KEY;

    if (!apiKey || apiKey !== validApiKey) {
        return res.status(401).send('Unauthorized. Invalid API key.');
    }

    // Forward to the route handler
    const PurchaseOrder = require('./models/PurchaseOrder');
    const Papa = require('papaparse');

    try {
        const purchaseOrders = await PurchaseOrder.find()
            .populate('lineItems')
            .sort({ poNumber: -1 });

        const csvData = [];
        purchaseOrders.forEach(po => {
            if (po.lineItems && po.lineItems.length > 0) {
                po.lineItems.forEach(item => {
                    csvData.push({
                        'PO_Number': po.poNumber || '',
                        'Vendor': po.vendor || '',
                        'PO_Type': po.poType || '',
                        'PO_Status': po.status || '',
                        'PO_NS_Status': po.nsStatus || '',
                        'PO_Priority': po.priority || '',
                        'PO_Location': po.location || '',
                        'PO_Tracking': po.trackingNumber || '',
                        'PO_ETA': po.eta ? new Date(po.eta).toISOString().split('T')[0] : '',
                        'PO_Date_Ordered': po.dateOrdered ? new Date(po.dateOrdered).toISOString().split('T')[0] : '',
                        'Item_Number': item.itemNumber || '',
                        'Variety': item.variety || '',
                        'Description': item.description || '',
                        'Location': item.locationName || '',
                        'Qty_Ordered': item.quantityOrdered || 0,
                        'Qty_Expected': item.quantityExpected || 0,
                        'Qty_Received': item.quantityReceived || 0,
                        'Unit': item.unit || '',
                        'Item_Status': item.status || '',
                        'Urgency': item.urgency || '',
                        'EAD': item.ead || '',
                        'Item_ETA': item.eta ? new Date(item.eta).toISOString().split('T')[0] : '',
                        'Item_Notes': item.notes || '',
                        'PO_Notes': po.notes || ''
                    });
                });
            } else {
                csvData.push({
                    'PO_Number': po.poNumber || '',
                    'Vendor': po.vendor || '',
                    'PO_Type': po.poType || '',
                    'PO_Status': po.status || '',
                    'PO_NS_Status': po.nsStatus || '',
                    'PO_Priority': po.priority || '',
                    'PO_Location': po.location || '',
                    'PO_Tracking': po.trackingNumber || '',
                    'PO_ETA': po.eta ? new Date(po.eta).toISOString().split('T')[0] : '',
                    'PO_Date_Ordered': po.dateOrdered ? new Date(po.dateOrdered).toISOString().split('T')[0] : '',
                    'Item_Number': '',
                    'Variety': '',
                    'Description': '',
                    'Location': '',
                    'Qty_Ordered': 0,
                    'Qty_Expected': 0,
                    'Qty_Received': 0,
                    'Unit': '',
                    'Item_Status': '',
                    'Urgency': '',
                    'EAD': '',
                    'Item_ETA': '',
                    'Item_Notes': '',
                    'PO_Notes': po.notes || ''
                });
            }
        });

        const csv = Papa.unparse(csvData);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="PurchaseOrders_${new Date().toISOString().split('T')[0]}.csv"`);
        res.send(csv);
    } catch (error) {
        console.error('❌ CSV export error:', error);
        res.status(500).send('Error: ' + error.message);
    }
});

// TEST ROUTE - Explicitly check if /purchase-orders/api/po-details/:id is reachable
app.get('/purchase-orders/api/po-details/test-route', (req, res) => {
    console.log('✅ TEST ROUTE HIT - /purchase-orders/api/po-details/test-route');
    res.json({ success: true, message: 'Test route works!', authenticated: req.isAuthenticated() });
});

app.use('/purchase-orders', ensureAuthenticated, ensureApproved, purchaseOrderRoutes);
app.use('/purchase-orders', ensureAuthenticated, ensureApproved, trackingRoutes); // NEW: Tracking routes
app.use('/shipments', ensureAuthenticated, ensureApproved, shipmentRoutes); // NEW: Shipment management
app.use('/organic-vendors', ensureAuthenticated, ensureApproved, organicVendorRoutes);
app.use('/vendors', ensureAuthenticated, ensureApproved, vendorRoutes);
app.use('/enhanced-vendors', ensureAuthenticated, ensureApproved, enhancedVendorRoutes);
app.use('/seed-partners', ensureAuthenticated, ensureApproved, seedPartnerRoutes); // NEW: Seed Home Import Partnership
app.use('/us-seed-partners', ensureAuthenticated, ensureApproved, usSeedPartnerRoutes); // NEW: US Seed Partnership
app.use('/staged-partners', ensureAuthenticated, ensureApproved, stagedPartnerRoutes); // NEW: Partner Staging/Approval
app.use('/tasks', ensureAuthenticated, ensureApproved, taskRoutes);
app.use('/receiving', ensureAuthenticated, ensureApproved, receivingRoutes);
app.use('/email-templates', ensureAuthenticated, ensureApproved, emailTemplateRoutes);
app.use('/musicbox', ensureAuthenticated, ensureApproved, musicboxRoutes);
// Debug route without authentication (for Render troubleshooting)
app.get('/statistics/debug/list-all', async (req, res) => {
    try {
        const DailyStatistics = require('./models/DailyStatistics');
        const allStats = await DailyStatistics.find()
            .select('periodType periodStart periodEnd generatedAt purchaseOrders.total lineItems.total')
            .sort({ periodStart: -1 })
            .limit(50);

        res.json({
            success: true,
            count: allStats.length,
            databaseConnected: require('mongoose').connection.readyState === 1,
            stats: allStats.map(s => ({
                id: s._id,
                periodType: s.periodType,
                periodStart: s.periodStart,
                periodEnd: s.periodEnd,
                generatedAt: s.generatedAt,
                totalPOs: s.purchaseOrders?.total || 0,
                totalItems: s.lineItems?.total || 0
            }))
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message,
            stack: error.stack
        });
    }
});
app.use('/statistics', ensureAuthenticated, ensureApproved, require('./routes/statistics')); // NEW: Daily Statistics
app.use('/forms', ensureAuthenticated, ensureApproved, formRoutes); // NEW: Forms management
app.use('/excel-files', ensureAuthenticated, ensureApproved, excelFileRoutes); // NEW: SharePoint Excel integration
app.use('/seed-catalog', ensureAuthenticated, ensureApproved, seedCatalogRoutes); // NEW: AI Seed Catalog
app.use('/wildwest', wildwestCatalogRoutes); // NEW: Wild West Seed Product Catalog
app.use('/dropshipments', ensureAuthenticated, ensureApproved, dropshipmentRoutes); // NEW: Dropshipment Tracking
app.use('/dropship', ensureAuthenticated, ensureApproved, dropshipRoutes);
app.use('/dropship-test', ensureAuthenticated, ensureApproved, dropshipTestRoutes);
// Quick Office 365 test route (unprotected for debugging)
app.get('/office365-test-direct', async (req, res) => {
    try {
        const office365ImapService = require('./services/office365ImapService');

        const envCheck = {
            OFFICE365_USER: process.env.OFFICE365_USER || 'NOT SET',
            OFFICE365_PASSWORD: process.env.OFFICE365_PASSWORD ? '***SET***' : 'NOT SET',
            OFFICE365_PASSWORD_LENGTH: process.env.OFFICE365_PASSWORD ? process.env.OFFICE365_PASSWORD.length : 0
        };

        // Test Office 365 IMAP connection
        let connectionTest = {
            status: 'unknown',
            error: null,
            stats: null
        };

        try {
            console.log('🔍 Testing Office 365 connection...');
            await office365ImapService.connect();
            console.log('✅ Office 365 connected successfully');
            const stats = await office365ImapService.getMailboxStats();
            console.log('📊 Office 365 stats:', stats);
            connectionTest = {
                status: 'success',
                error: null,
                stats: stats
            };
            office365ImapService.disconnect();
            console.log('👋 Office 365 disconnected');
        } catch (error) {
            console.error('❌ Office 365 connection failed:', error.message);
            connectionTest = {
                status: 'failed',
                error: error.message,
                stats: null
            };
        }

        res.json({
            environment: envCheck,
            connection: connectionTest,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('❌ Test route error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Test dashboard vendor links (unprotected for debugging)
app.get('/test-dashboard-vendor-links', async (req, res) => {
    try {
        const PurchaseOrder = require('./models/PurchaseOrder');
        const Vendor = require('./models/Vendor');

        // Get a few sample POs
        const samplePOs = await PurchaseOrder.find().limit(3).lean();

        // Get unique vendors
        const uniqueVendors = [...new Set(samplePOs.map(po => po.vendor).filter(Boolean))];

        // Get vendor records
        const vendorRecords = await Vendor.find({
            $or: [
                { vendorName: { $in: uniqueVendors } },
                { vendorCode: { $in: uniqueVendors } }
            ]
        }).lean();

        // Create mapping
        const vendorMap = {};
        vendorRecords.forEach(vendor => {
            vendorMap[vendor.vendorName] = vendor._id;
            if (vendor.vendorCode) {
                vendorMap[vendor.vendorCode] = vendor._id;
            }
        });

        // Generate HTML for testing
        let html = `
        <html>
        <head>
            <title>Test Vendor Links</title>
            <style>
                .vendor-link { color: #007bff; text-decoration: none; }
                .vendor-link:hover { color: #0056b3; text-decoration: underline; }
                table { border-collapse: collapse; width: 100%; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background-color: #f2f2f2; }
            </style>
        </head>
        <body>
            <h1>Vendor Links Test</h1>
            <h2>Vendor Mapping Debug</h2>
            <p>Total vendors in mapping: ${Object.keys(vendorMap).length}</p>
            <p>Vendor map keys: ${Object.keys(vendorMap).join(', ')}</p>
            
            <h2>Sample Purchase Orders</h2>
            <table>
                <tr><th>PO Number</th><th>Vendor</th><th>Has Link?</th><th>Vendor Display</th></tr>`;

        samplePOs.forEach(po => {
            const hasLink = vendorMap && vendorMap[po.vendor];
            const vendorDisplay = hasLink
                ? `<a href="/vendors/${vendorMap[po.vendor]}" class="vendor-link" title="View ${po.vendor} profile">${po.vendor}</a>`
                : po.vendor;

            html += `<tr>
                <td>${po.poNumber}</td>
                <td>${po.vendor}</td>
                <td>${hasLink ? '✅' : '❌'}</td>
                <td>${vendorDisplay}</td>
            </tr>`;
        });

        html += `</table></body></html>`;
        res.send(html);

    } catch (error) {
        res.status(500).send(`Error: ${error.message}<br>Stack: ${error.stack}`);
    }
});

// Debug vendor mapping endpoint
app.get('/debug-vendor-links', async (req, res) => {
    try {
        const Vendor = require('./models/Vendor');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Get first 10 purchase orders
        const samplePOs = await PurchaseOrder.find().limit(10).lean();
        const vendorNamesFromPOs = [...new Set(samplePOs.map(po => po.vendor).filter(Boolean))];

        // Get all vendor records
        const allVendors = await Vendor.find().lean();

        // Get vendor records that match PO vendor names
        const vendorRecords = await Vendor.find({
            $or: [
                { vendorName: { $in: vendorNamesFromPOs } },
                { vendorCode: { $in: vendorNamesFromPOs } }
            ]
        }).lean();

        // Create mapping
        const vendorMap = {};
        vendorRecords.forEach(vendor => {
            vendorMap[vendor.vendorName] = vendor._id;
            if (vendor.vendorCode) {
                vendorMap[vendor.vendorCode] = vendor._id;
            }
        });

        res.json({
            poVendorNames: vendorNamesFromPOs,
            allVendorCount: allVendors.length,
            matchingVendors: vendorRecords.map(v => ({
                id: v._id,
                name: v.vendorName,
                code: v.vendorCode
            })),
            vendorMap,
            samplePOsWithLinks: samplePOs.map(po => ({
                poNumber: po.poNumber,
                vendor: po.vendor,
                hasVendorRecord: !!vendorMap[po.vendor],
                vendorId: vendorMap[po.vendor] || null,
                linkUrl: vendorMap[po.vendor] ? `/vendors/${vendorMap[po.vendor]}` : null
            })),
            debug: {
                vendorMapKeys: Object.keys(vendorMap),
                vendorMapSize: Object.keys(vendorMap).length
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message, stack: error.stack });
    }
});

// Quick vendor mapping test route (unprotected for debugging)
app.get('/test-vendor-mapping', async (req, res) => {
    try {
        const Vendor = require('./models/Vendor');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Get some sample purchase orders
        const samplePOs = await PurchaseOrder.find().limit(5).lean();
        const vendorNames = samplePOs.map(po => po.vendor).filter(Boolean);

        // Get vendor records
        const vendorRecords = await Vendor.find({
            $or: [
                { vendorName: { $in: vendorNames } },
                { vendorCode: { $in: vendorNames } }
            ]
        }).lean();

        // Create mapping
        const vendorMap = {};
        vendorRecords.forEach(vendor => {
            vendorMap[vendor.vendorName] = vendor._id;
            if (vendor.vendorCode) {
                vendorMap[vendor.vendorCode] = vendor._id;
            }
        });

        res.json({
            samplePOs: samplePOs.map(po => ({
                poNumber: po.poNumber,
                vendor: po.vendor,
                vendorId: vendorMap[po.vendor] || null,
                hasLink: !!vendorMap[po.vendor]
            })),
            vendorRecords: vendorRecords.map(v => ({
                id: v._id,
                name: v.vendorName,
                code: v.vendorCode
            })),
            vendorMap,
            totalVendors: await Vendor.countDocuments(),
            totalPOs: await PurchaseOrder.countDocuments()
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.use('/mail', ensureAuthenticated, ensureApproved, mailRoutes);
app.get(['/email-client', '/email-client/*splat'], (req, res) => res.redirect(301, '/mail'));
app.use('/household', ensureAuthenticated, ensureApproved, householdRoutes);
app.use('/food', ensureAuthenticated, ensureApproved, foodRoutes);
app.use('/story', ensureAuthenticated, ensureApproved, storyRoutes);
app.use('/medicine', ensureAuthenticated, ensureApproved, medicineRoutes);
app.use('/bulletin', bulletinRoutes); // Temporarily remove auth for testing
app.use('/hymns', hymnRoutes); // Remove authentication requirement for hymn search
app.use('/ebm', ensureAuthenticated, ensureApproved, ebmRoutes);
app.use('/grocery', ensureAuthenticated, ensureApproved, groceryRoutes);
app.use('/harvest', ensureAuthenticated, ensureApproved, harvestRoutes);
app.use('/greatestjoy', ensureAuthenticated, ensureApproved, greatestjoyOAuthRoutes); // OAuth routes (must come before general routes)
app.use('/greatestjoy', ensureAuthenticated, ensureApproved, greatestjoyRoutes);
app.use('/greatestjoy/familycircles', ensureAuthenticated, ensureApproved, familycirclesRoutes);
app.use('/api/report-configs', reportConfigRoutes); // NEW: Saved report configurations

// Public email template routes for dashboard access (read-only)
app.use('/public/email-templates', emailTemplateRoutes);

// API routes - Order matters! More specific routes must come first
app.use('/api/announcements', announcementRoutes); // Announcement API routes - MUST be before /api

// NetSuite URL API routes - MUST be before /api mount to avoid being caught by /:id route
app.post('/api/save-netsuite-url', ensureAuthenticated, ensureApproved, express.json(), (req, res) => {
    try {
        const { url } = req.body;
        if (!url) {
            return res.status(400).json({ success: false, error: 'URL is required' });
        }
        // Store in session for now - could be saved to database if needed
        req.session.netsuiteExportUrl = url;
        console.log('✅ NetSuite export URL saved:', url);
        res.json({ success: true });
    } catch (error) {
        console.error('❌ Error saving NetSuite URL:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/get-netsuite-url', ensureAuthenticated, ensureApproved, (req, res) => {
    try {
        const url = req.session.netsuiteExportUrl || 'https://4774474.app.netsuite.com/app/reporting/reportrunner.nl?cr=545&reload=T&whence=&siaT=1763569172700';
        res.json({ success: true, url });
    } catch (error) {
        console.error('❌ Error getting NetSuite URL:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Temporary unprotected food routes for testing
app.use('/food-test', foodRoutes);
app.use('/api', ensureAuthenticated, ensureApproved, purchaseOrderRoutes); // API routes for AJAX calls

// Root route - show module grid for all users
app.get('/', async (req, res) => {
    let user = req.user;
    
    // If user is logged in but doesn't have module preferences, initialize them
    if (user && (!user.modulePreferences || user.modulePreferences.length === 0)) {
        try {
            const User = require('./models/User');
            const defaultModules = ['po', 'vendors', 'seeds', 'wildwest', 'food', 'household', 'story', 'medicine', 'bulletin', 'hymns', 'grocery', 'photos'];
            await User.findByIdAndUpdate(user._id, {
                modulePreferences: defaultModules
            });
            user.modulePreferences = defaultModules;
        } catch (error) {
            console.error('Error initializing module preferences:', error);
        }
    }
    
    res.render('module-grid', {
        user: user,
        messages: {
            error: req.flash('error'),
            success: req.flash('success'),
            info: req.flash('info')
        }
    });
});

// Save user module preferences
app.post('/api/module-preferences', ensureAuthenticated, async (req, res) => {
    try {
        const { moduleOrder } = req.body;
        
        if (!Array.isArray(moduleOrder) || moduleOrder.length === 0) {
            return res.status(400).json({ success: false, message: 'Invalid module order' });
        }
        
        const User = require('./models/User');
        await User.findByIdAndUpdate(req.user._id, {
            modulePreferences: moduleOrder
        });
        
        res.json({ success: true, message: 'Module preferences saved' });
    } catch (error) {
        console.error('Error saving module preferences:', error);
        res.status(500).json({ success: false, message: 'Error saving preferences' });
    }
});

// Session keepalive endpoint - refreshes session for active users
app.post('/api/keepalive', (req, res) => {
    if (req.isAuthenticated()) {
        // Touch the session to refresh its expiration
        req.session.touch();
        res.json({
            success: true,
            authenticated: true,
            sessionID: req.sessionID ? req.sessionID.substring(0, 8) + '...' : null
        });
    } else {
        res.status(401).json({
            success: false,
            authenticated: false,
            message: 'Session expired'
        });
    }
});

// Auth status check endpoint
app.get('/api/auth-status', (req, res) => {
    res.json({
        authenticated: req.isAuthenticated(),
        user: req.isAuthenticated() ? {
            id: req.user._id,
            username: req.user.username,
            role: req.user.role
        } : null
    });
});

// NetSuite PO line items import endpoint
app.post('/api/import-netsuite', ensureAuthenticated, async (req, res) => {
    try {
        const { data, targetPOId, addToExisting } = req.body;
        const PurchaseOrder = require('./models/PurchaseOrder');
        const LineItem = require('./models/LineItem');

        if (!data || !data.trim()) {
            return res.status(400).json({ success: false, error: 'No data provided' });
        }

        console.log('📋 Processing NetSuite line items import...');
        console.log(`   Data length: ${data.length} characters`);
        console.log(`   Target PO ID: ${targetPOId || 'auto-detect'}`);
        console.log(`   Add to existing: ${addToExisting}`);

        // Parse the pasted NetSuite data
        const lines = data.split('\n').map(line => line.trim()).filter(line => line.length > 0);

        if (lines.length < 2) {
            return res.status(400).json({ success: false, error: 'Insufficient data. Please paste the line items table with headers.' });
        }

        // Detect format: headers in single line (tab-separated) or separate lines
        const firstLine = lines[0];
        const isTabDelimited = firstLine.includes('\t');

        let headers = [];
        let dataStartIndex = 0;

        if (isTabDelimited) {
            // Format 1: Headers in single line, tab-delimited
            headers = firstLine.split('\t').map(h => h.trim());
            dataStartIndex = 1;
            console.log('   Format: Tab-delimited (headers in single line)');
        } else {
            // Format 2: Each header on a separate line
            // Look for common header patterns
            const headerPatterns = ['Item', 'Vendor Name', 'Quantity', 'Description', 'Rate', 'Amount'];
            let headerEndIndex = 0;

            for (let i = 0; i < Math.min(lines.length, 20); i++) {
                if (headerPatterns.some(pattern => lines[i].toLowerCase().includes(pattern.toLowerCase()))) {
                    headers.push(lines[i]);
                    headerEndIndex = i + 1;
                } else if (headers.length > 0) {
                    // Found first data line after headers
                    break;
                }
            }

            dataStartIndex = headerEndIndex;
            console.log('   Format: Separate line headers');
        }

        console.log(`   Found ${headers.length} headers:`, headers);
        console.log(`   Data starts at line ${dataStartIndex}`);

        // Parse data rows
        const lineItems = [];
        for (let i = dataStartIndex; i < lines.length; i++) {
            const line = lines[i];

            // Skip lines that look like totals or empty
            if (!line || line.toLowerCase().includes('total') || line.length < 10) {
                continue;
            }

            // Split by tabs if tab-delimited
            const values = isTabDelimited ? line.split('\t') : [line];

            if (values.length >= 3) {
                // Extract key fields (adjust indices based on your NetSuite format)
                const item = values[0] || '';
                const quantity = parseFloat((values[2] || '0').replace(/,/g, '')) || 0;
                const description = values[3] || values[1] || '';
                const rate = parseFloat((values[5] || values[4] || '0').replace(/[$,]/g, '')) || 0;
                const amount = parseFloat((values[6] || values[5] || '0').replace(/[$,]/g, '')) || 0;

                if (quantity > 0 && description) {
                    lineItems.push({
                        item,
                        quantity,
                        description,
                        rate,
                        amount
                    });
                }
            }
        }

        console.log(`   Parsed ${lineItems.length} line items`);

        if (lineItems.length === 0) {
            return res.status(400).json({ success: false, error: 'No valid line items found in the data' });
        }

        // Find the target PO
        let targetPO;
        if (targetPOId) {
            targetPO = await PurchaseOrder.findById(targetPOId);
        } else {
            // Auto-detect: look for PO number in the first item
            const firstItem = lineItems[0].item;
            const poMatch = firstItem.match(/PO\d+/i);
            if (poMatch) {
                const poNumber = poMatch[0].toUpperCase();
                targetPO = await PurchaseOrder.findOne({ poNumber });
                console.log(`   Auto-detected PO: ${poNumber}`);
            }
        }

        if (!targetPO) {
            return res.status(404).json({ success: false, error: 'Target purchase order not found' });
        }

        console.log(`   Target PO: ${targetPO.poNumber}`);

        // Delete existing line items if not adding to existing
        if (!addToExisting) {
            const deleteResult = await LineItem.deleteMany({ poId: targetPO._id });
            console.log(`   Deleted ${deleteResult.deletedCount} existing line items`);
        }

        // Create new line items
        let imported = 0;
        for (const item of lineItems) {
            try {
                await LineItem.create({
                    poId: targetPO._id,
                    poNumber: targetPO.poNumber,
                    itemDescription: item.description,
                    quantity: item.quantity,
                    quantityExpected: item.quantity,
                    quantityReceived: 0,
                    rate: item.rate,
                    amount: item.amount,
                    received: false,
                    createdAt: new Date()
                });
                imported++;
            } catch (error) {
                console.error(`   Error creating line item:`, error.message);
            }
        }

        console.log(`✅ Successfully imported ${imported} line items for PO ${targetPO.poNumber}`);

        res.json({
            success: true,
            imported,
            poNumber: targetPO.poNumber
        });

    } catch (error) {
        console.error('❌ NetSuite import error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Splash page route (can be accessed directly)
app.get('/splash', (req, res) => {
    res.render('splash', {
        user: req.isAuthenticated() ? req.user : null,
        messages: {
            error: req.flash('error'),
            success: req.flash('success'),
            info: req.flash('info')
        }
    });
});

// Welcome route for new users
app.get('/welcome', (req, res) => {
    req.flash('success', 'Welcome to Become (BCMS)! Please sign in to get started.');
    res.redirect('/splash');
});

// System status route (for debugging)
app.get('/status', (req, res) => {
    res.json({
        server: 'Running',
        mongodb: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
        authenticated: req.isAuthenticated(),
        user: req.isAuthenticated() ? {
            username: req.user.username,
            role: req.user.role,
            status: req.user.status
        } : null,
        timestamp: new Date().toISOString()
    });
});

// Upload route (require authentication)
app.get('/upload', ensureAuthenticated, ensureApproved, (req, res) => res.render('upload'));

// Excel Reports Manager page
app.get('/excel-reports', ensureAuthenticated, ensureApproved, (req, res) => {
    // Automatically detect the base URL from the request
    const protocol = req.protocol;
    const host = req.get('host');
    const baseUrl = process.env.BASE_URL || `${protocol}://${host}`;

    res.render('excel-reports', {
        user: req.user,
        baseUrl: baseUrl
    });
});

// Manage Auto-Updating Reports page
app.get('/manage-auto-reports', ensureAuthenticated, ensureApproved, (req, res) => {
    res.render('manage-auto-reports', { user: req.user });
});

// Main dashboard route (redirect to purchase orders for now)
app.get('/dashboard', ensureAuthenticated, ensureApproved, (req, res) => {
    res.redirect('/purchase-orders');
});

// DIAGNOSTIC: Super simple test route
app.get('/simple-test-route', (req, res) => {
    console.log('🎯 SIMPLE TEST ROUTE HIT!');
    res.send('<h1>Simple Test Route Works!</h1>');
});

// Manage PO URLs page (post-import)
app.get('/manage-po-urls', ensureAuthenticated, ensureApproved, (req, res) => {
    console.log('🔗 === MANAGE PO URLS ROUTE HIT ===');
    console.log('🔗 User:', req.user?.username);

    try {
        res.render('manage-urls', {
            user: req.user
        });
        console.log('✅ Manage URLs page rendered successfully');
    } catch (error) {
        console.error('❌ Error rendering manage-urls:', error);
        res.status(500).send('Error: ' + error.message);
    }
});

// Email Templates Management UI
app.get('/manage-email-templates', ensureAuthenticated, ensureApproved, (req, res) => {
    console.log('📧 === EMAIL TEMPLATES ROUTE HIT ===');
    console.log('📧 User:', req.user?.username);
    console.log('📧 User approved:', req.user?.approved);
    console.log('📧 Attempting to render: email-templates');

    try {
        res.render('email-templates', {
            user: req.user
        });
        console.log('✅ Email templates rendered successfully');
    } catch (error) {
        console.error('❌ Error rendering email-templates:', error);
        res.status(500).send('Error: ' + error.message);
    }
});

// TEMP: Test route without auth to diagnose
app.get('/test-email-templates', (req, res) => {
    console.log('🧪 === TEST EMAIL TEMPLATES ROUTE HIT (NO AUTH) ===');
    console.log('🧪 Attempting to render: email-templates');

    try {
        res.render('email-templates', {
            user: { username: 'test', approved: true }
        });
        console.log('✅ TEST: Email templates rendered successfully');
    } catch (error) {
        console.error('❌ TEST: Error rendering email-templates:', error);
        res.status(500).send('Error: ' + error.message);
    }
});

// Food dashboard route
app.get('/food-dashboard', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        const FoodItem = require('./models/FoodItem');
        const Recipe = require('./models/Recipe');
        const MealPlan = require('./models/MealPlan');
        const ShoppingList = require('./models/ShoppingList');

        // Get basic stats for the dashboard
        const recipes = await Recipe.countDocuments();
        const favoriteRecipes = await Recipe.countDocuments({ isFavorite: true });

        // Shopping lists stats
        const activeLists = await ShoppingList.countDocuments({
            status: { $in: ['Planning', 'Ready', 'Shopping'] }
        });
        const shoppingLists = await ShoppingList.find({
            status: { $in: ['Planning', 'Ready', 'Shopping'] }
        });
        const itemsPending = shoppingLists.reduce((total, list) => {
            return total + list.items.filter(item => !item.isPurchased).length;
        }, 0);
        const estimatedCost = shoppingLists.reduce((total, list) => {
            return total + (list.totalEstimatedCost || 0);
        }, 0);

        // Meal plan stats
        const mealPlans = await MealPlan.countDocuments();
        const activeMealPlans = await MealPlan.find({
            endDate: { $gte: new Date() }
        });
        const mealsPlanned = activeMealPlans.reduce((total, plan) => {
            return total + (plan.meals ? plan.meals.length : 0);
        }, 0);

        // Calculate days ahead for meal plans
        let maxDaysAhead = 0;
        activeMealPlans.forEach(plan => {
            if (plan.endDate) {
                const daysAhead = Math.ceil((plan.endDate - new Date()) / (1000 * 60 * 60 * 24));
                if (daysAhead > maxDaysAhead) maxDaysAhead = daysAhead;
            }
        });

        const stats = {
            foodItems: await FoodItem.countDocuments(),
            recipes: recipes,
            mealPlans: mealPlans,
            pantryItems: await FoodItem.countDocuments({ quantity: { $gt: 0 } }),
            expiringSoon: await FoodItem.countDocuments({
                expirationDate: {
                    $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days from now
                }
            }),
            lowStock: await FoodItem.countDocuments({
                quantity: { $lt: 5, $gt: 0 }
            }),
            favoriteRecipes: favoriteRecipes,
            recentCooks: 0, // Can be implemented later with a RecentCook model
            activeLists: activeLists,
            itemsPending: itemsPending,
            estimatedCost: Math.round(estimatedCost),
            mealsPlanned: mealsPlanned,
            daysAhead: maxDaysAhead
        };

        res.render('food-dashboard', {
            user: req.user,
            stats: stats
        });
    } catch (error) {
        console.error('Error loading food dashboard:', error);
        res.status(500).send('Error loading food dashboard: ' + error.message);
    }
});

// ==============================================================
// EXCEL REPORTS API ROUTES
// ==============================================================

// Helper function to get report file info
function getReportInfo(filePath) {
    try {
        if (fs.existsSync(filePath)) {
            const stats = fs.statSync(filePath);
            const fileDate = new Date(stats.mtime);

            // Try to read Excel file to get row/column count
            let rowCount = 0;
            let columnCount = 0;
            try {
                const workbook = XLSX.readFile(filePath);
                const firstSheetName = workbook.SheetNames[0];
                if (firstSheetName) {
                    const worksheet = workbook.Sheets[firstSheetName];
                    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
                    rowCount = range.e.r - range.s.r; // Subtract header row
                    columnCount = range.e.c - range.s.c + 1;
                }
            } catch (xlsxError) {
                console.error('Could not read Excel file structure:', xlsxError.message);
            }

            return {
                exists: true,
                size: `${Math.round(stats.size / 1024)} KB`,
                sizeBytes: stats.size,
                rows: rowCount,
                columns: columnCount,
                timestamp: fileDate.toLocaleString('en-US', {
                    timeZone: 'America/Los_Angeles',
                    month: '2-digit',
                    day: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true
                }),
                mtime: stats.mtime
            };
        }
    } catch (error) {
        console.error(`Error getting info for ${filePath}:`, error);
    }
    return {
        exists: false,
        size: 'N/A',
        timestamp: 'Not generated',
        mtime: null
    };
}

// API: Get status of all reports
app.get('/api/excel-reports/status', ensureAuthenticated, ensureApproved, (req, res) => {
    try {
        const reports = {
            main: getReportInfo(EXCEL_CACHE_FILE),
            unreceived: getReportInfo(UNRECEIVED_CACHE_FILE),
            approval: getReportInfo(WAITING_APPROVAL_CACHE_FILE)
        };

        // Find the most recent update
        const timestamps = [
            reports.main.exists ? reports.main.mtime : null,
            reports.unreceived.exists ? reports.unreceived.mtime : null,
            reports.approval.exists ? reports.approval.mtime : null
        ].filter(t => t !== null);

        const lastUpdate = timestamps.length > 0 ? new Date(Math.max(...timestamps)) : new Date();

        res.json({
            success: true,
            lastUpdate: lastUpdate.toISOString(),
            reports: reports
        });
    } catch (error) {
        console.error('Error getting report status:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// API: Refresh specific report
app.post('/api/excel-reports/refresh/:type', ensureAuthenticated, ensureApproved, async (req, res) => {
    const { type } = req.params;

    try {
        let reportInfo;

        switch (type) {
            case 'main':
                await generateExcelCache();
                reportInfo = getReportInfo(EXCEL_CACHE_FILE);
                break;
            case 'unreceived':
                await generateUnreceivedItemsReport();
                reportInfo = getReportInfo(UNRECEIVED_CACHE_FILE);
                break;
            case 'approval':
                await generateWaitingForApprovalReport();
                reportInfo = getReportInfo(WAITING_APPROVAL_CACHE_FILE);
                break;
            default:
                return res.status(400).json({ success: false, error: 'Invalid report type' });
        }

        res.json({
            success: true,
            message: `Report regenerated successfully`,
            report: reportInfo,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error(`Error refreshing ${type} report:`, error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Legacy endpoint for backward compatibility
app.post('/purchase-orders/refresh-excel-cache', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        await generateExcelCache();
        await generateUnreceivedItemsReport();
        await generateWaitingForApprovalReport();
        res.json({
            success: true,
            message: 'All Excel reports regenerated successfully',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error refreshing Excel cache:', error);
        res.status(500).json({ success: false, error: 'Error refreshing Excel cache' });
    }
});

// API: Generate Excel from saved report configuration
app.post('/api/excel-reports/generate-from-config/:configId', ensureAuthenticated, ensureApproved, async (req, res) => {
    const { configId } = req.params;

    try {
        const ReportConfig = require('./models/ReportConfig');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Load the configuration
        const config = await ReportConfig.findById(configId);

        if (!config) {
            return res.status(404).json({ success: false, error: 'Configuration not found' });
        }

        // Check access permission
        if (!config.canAccess(req.user)) {
            return res.status(403).json({ success: false, error: 'Access denied' });
        }

        // Record usage
        await config.recordUsage();

        // Fetch data based on report type
        let data = [];
        const purchaseOrders = await PurchaseOrder.find().populate('lineItems').sort({ dateOrdered: -1 });

        if (config.reportType === 'unreceived-items') {
            // Generate unreceived items data
            purchaseOrders.forEach(po => {
                if (po.lineItems && po.lineItems.length > 0) {
                    po.lineItems.forEach(item => {
                        const qtyExpected = item.qtyExpected || item.qtyOrdered || 0;
                        const qtyReceived = item.qtyReceived || 0;
                        const qtyRemaining = qtyExpected - qtyReceived;

                        if (qtyRemaining > 0) {
                            // Apply filters from config
                            const matchesType = !config.config.types || config.config.types.length === 0 ||
                                config.config.types.some(t => t.checked && t.value === po.poType);
                            const matchesStatus = !config.config.statuses || config.config.statuses.length === 0 ||
                                config.config.statuses.some(s => s.checked && s.value === item.status);
                            const matchesUrgency = !config.config.urgencies || config.config.urgencies.length === 0 ||
                                config.config.urgencies.some(u => u.checked && u.value === item.urgency);

                            if (matchesType && matchesStatus && matchesUrgency) {
                                const row = {
                                    'PO Number': po.poNumber || '',
                                    'Vendor': po.vendor || '',
                                    'PO Type': po.poType || '',
                                    'Item Number': item.itemNumber || '',
                                    'Variety': item.variety || '',
                                    'Description': item.description || '',
                                    'Location': item.location || '',
                                    'Qty Expected': qtyExpected,
                                    'Qty Received': qtyReceived,
                                    'Qty Remaining': qtyRemaining,
                                    'Unit': item.unit || '',
                                    'Item Status': item.status || '',
                                    'Urgency': item.urgency || '',
                                    'EAD': item.ead ? item.ead.toISOString().split('T')[0] : '',
                                    'Item ETA': item.eta ? item.eta.toISOString().split('T')[0] : '',
                                    'PO Status': po.status || '',
                                    'PO ETA': po.eta ? po.eta.toISOString().split('T')[0] : '',
                                    'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
                                    'Tracking': po.tracking || '',
                                    'Item Notes': item.notes || '',
                                    'PO Notes': po.notes || ''
                                };

                                // Only include selected columns
                                const filteredRow = {};
                                if (config.config.columns) {
                                    config.config.columns.forEach(col => {
                                        if (col.checked) {
                                            const columnName = col.id.replace('col_', '').replace(/_/g, ' ')
                                                .split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                                            if (row[columnName] !== undefined) {
                                                filteredRow[columnName] = row[columnName];
                                            }
                                        }
                                    });
                                    data.push(Object.keys(filteredRow).length > 0 ? filteredRow : row);
                                } else {
                                    data.push(row);
                                }
                            }
                        }
                    });
                }
            });
        } else if (config.reportType === 'waiting-for-approval') {
            // Generate waiting for approval data
            const approvalStatuses = ['Waiting for approval', 'waiting for approval'];

            purchaseOrders.forEach(po => {
                if (approvalStatuses.includes(po.status)) {
                    // Apply filters from config
                    const matchesType = !config.config.types || config.config.types.length === 0 ||
                        config.config.types.some(t => t.checked && t.value === po.poType);

                    if (matchesType) {
                        if (po.lineItems && po.lineItems.length > 0) {
                            po.lineItems.forEach(item => {
                                const matchesStatus = !config.config.statuses || config.config.statuses.length === 0 ||
                                    config.config.statuses.some(s => s.checked && s.value === item.status);

                                if (matchesStatus) {
                                    data.push({
                                        'PO Number': po.poNumber || '',
                                        'Vendor': po.vendor || '',
                                        'PO Type': po.poType || '',
                                        'PO Status': po.status || '',
                                        'Priority': po.priority || '',
                                        'Item Number': item.itemNumber || '',
                                        'Variety': item.variety || '',
                                        'Description': item.description || '',
                                        'Location': item.location || '',
                                        'Qty Ordered': item.qtyOrdered || 0,
                                        'Unit': item.unit || '',
                                        'Urgency': item.urgency || '',
                                        'EAD': item.ead ? item.ead.toISOString().split('T')[0] : '',
                                        'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
                                        'Item Notes': item.notes || '',
                                        'PO Notes': po.notes || ''
                                    });
                                }
                            });
                        } else {
                            data.push({
                                'PO Number': po.poNumber || '',
                                'Vendor': po.vendor || '',
                                'PO Type': po.poType || '',
                                'PO Status': po.status || '',
                                'Priority': po.priority || '',
                                'Item Number': '',
                                'Variety': '',
                                'Description': '',
                                'Location': '',
                                'Qty Ordered': 0,
                                'Unit': '',
                                'Urgency': '',
                                'EAD': '',
                                'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
                                'Item Notes': '',
                                'PO Notes': po.notes || ''
                            });
                        }
                    }
                }
            });
        }

        // Generate Excel file
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(workbook, worksheet, config.name.substring(0, 31));

        // Generate buffer
        const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        // Send file
        const filename = `${config.name.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', buffer.length);
        res.send(buffer);

        console.log(`📥 Generated Excel from config: ${config.name} (${data.length} rows)`);
    } catch (error) {
        console.error('Error generating Excel from config:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ==============================================================
// AUTO-REPORTS API ENDPOINTS
// ==============================================================

// Get all auto-reports (user's own + public ones if they exist in future)
app.get('/api/auto-reports', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        const AutoReport = require('./models/AutoReport');

        // Admins see all, regular users see only their own
        const query = req.user.role === 'admin'
            ? {}
            : { createdBy: req.user._id };

        const reports = await AutoReport.find(query)
            .populate('reportConfigId', 'name reportType')
            .sort({ createdAt: -1 });

        res.json(reports);
    } catch (error) {
        console.error('Error fetching auto-reports:', error);
        res.status(500).json({ error: error.message });
    }
});

// Create new auto-report
app.post('/api/auto-reports', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        const AutoReport = require('./models/AutoReport');
        const ReportConfig = require('./models/ReportConfig');
        const { name, description, reportConfigId, urlPath, frequency } = req.body;

        // Validate the report config exists and user has access
        const config = await ReportConfig.findById(reportConfigId);
        if (!config) {
            return res.status(404).json({ error: 'Report configuration not found' });
        }

        if (!config.canAccess(req.user)) {
            return res.status(403).json({ error: 'You do not have access to this configuration' });
        }

        // Check for duplicate URL path
        const existingReport = await AutoReport.findOne({ urlPath: `/purchase-orders/reports/${urlPath}` });
        if (existingReport) {
            return res.status(400).json({ error: 'A report with this URL path already exists' });
        }

        // Create cron expression based on frequency
        let cronExpression = '0 * * * *'; // Default: hourly
        if (frequency === 'daily') {
            cronExpression = '0 0 * * *'; // Daily at midnight
        }

        // Create the auto-report
        const autoReport = new AutoReport({
            name,
            description,
            reportConfigId,
            urlPath,
            generationFrequency: frequency,
            cronExpression,
            createdBy: req.user._id,
            createdByUsername: req.user.username
        });

        await autoReport.save();

        // Generate the report immediately
        await generateAutoReport(autoReport._id);

        console.log(`✅ Created auto-report: ${name} by ${req.user.username}`);
        res.json(autoReport);
    } catch (error) {
        console.error('Error creating auto-report:', error);
        res.status(500).json({ error: error.message });
    }
});

// Generate auto-report now (manual trigger)
app.post('/api/auto-reports/:id/generate', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        const AutoReport = require('./models/AutoReport');
        const report = await AutoReport.findById(req.params.id).populate('reportConfigId');

        if (!report) {
            return res.status(404).json({ error: 'Report not found' });
        }

        if (!report.canAccess(req.user)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Log the configuration for debugging
        console.log(`\n=== MANUAL GENERATION TRIGGERED ===`);
        console.log(`Report: ${report.name}`);
        console.log(`Config ID: ${report.reportConfigId?._id}`);
        console.log(`Config Type: ${report.reportConfigId?.reportType}`);
        console.log(`Config Details:`, JSON.stringify(report.reportConfigId?.config, null, 2));

        await generateAutoReport(report._id);

        res.json({ success: true, message: 'Report generated successfully' });
    } catch (error) {
        console.error('Error generating auto-report:', error);
        res.status(500).json({ error: error.message });
    }
});

// Toggle auto-report active status
app.put('/api/auto-reports/:id/toggle', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        const AutoReport = require('./models/AutoReport');
        const report = await AutoReport.findById(req.params.id);

        if (!report) {
            return res.status(404).json({ error: 'Report not found' });
        }

        if (!report.canModify(req.user)) {
            return res.status(403).json({ error: 'You do not have permission to modify this report' });
        }

        report.isActive = req.body.isActive;
        await report.save();

        console.log(`${report.isActive ? '▶️' : '⏸️'} Auto-report ${report.isActive ? 'activated' : 'deactivated'}: ${report.name}`);
        res.json(report);
    } catch (error) {
        console.error('Error toggling auto-report:', error);
        res.status(500).json({ error: error.message });
    }
});

// Delete auto-report
app.delete('/api/auto-reports/:id', ensureAuthenticated, ensureApproved, async (req, res) => {
    try {
        const AutoReport = require('./models/AutoReport');
        const report = await AutoReport.findById(req.params.id);

        if (!report) {
            return res.status(404).json({ error: 'Report not found' });
        }

        if (!report.canModify(req.user)) {
            return res.status(403).json({ error: 'You do not have permission to delete this report' });
        }

        // Delete the cache file if it exists
        const cacheFilePath = path.join(EXCEL_CACHE_DIR, report.cacheFileName);
        if (fs.existsSync(cacheFilePath)) {
            fs.unlinkSync(cacheFilePath);
            console.log(`🗑️ Deleted cache file: ${report.cacheFileName}`);
        }

        await AutoReport.findByIdAndDelete(req.params.id);

        console.log(`🗑️ Deleted auto-report: ${report.name} by ${req.user.username}`);
        res.json({ success: true, message: 'Report deleted successfully' });
    } catch (error) {
        console.error('Error deleting auto-report:', error);
        res.status(500).json({ error: error.message });
    }
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(500).render('error', {
        message: 'Something went wrong!',
        error: process.env.NODE_ENV === 'development' ? err : {}
    });
});

// 404 handler - redirect to splash with helpful message OR return JSON for API requests
app.use((req, res) => {
    // If it's an AJAX/API request, return JSON error instead of redirect
    if (req.xhr || req.headers.accept?.indexOf('json') > -1 || req.path.startsWith('/api')) {
        return res.status(404).json({
            success: false,
            error: 'Not found',
            path: req.originalUrl
        });
    }

    req.flash('info', `The page "${req.originalUrl}" was not found. Here's what you can do from here:`);
    res.redirect('/splash');
});

const PORT = process.env.PORT || 3002;

// ==============================================================
// EXCEL CACHE CONFIGURATION
// ==============================================================
const EXCEL_CACHE_DIR = path.join(__dirname, 'cache');
const EXCEL_CACHE_FILE = path.join(EXCEL_CACHE_DIR, 'purchase-orders-latest.xlsx');
const UNRECEIVED_CACHE_FILE = path.join(EXCEL_CACHE_DIR, 'unreceived-items-report.xlsx');
const WAITING_APPROVAL_CACHE_FILE = path.join(EXCEL_CACHE_DIR, 'waiting-for-approval-report.xlsx');

// Ensure cache directory exists
if (!fs.existsSync(EXCEL_CACHE_DIR)) {
    fs.mkdirSync(EXCEL_CACHE_DIR, { recursive: true });
}

// ==============================================================
// PERMANENT SOLUTION: Auto-Generate Excel File Every Hour
// ==============================================================

// Function to generate Excel file
async function generateExcelCache() {
    try {
        console.log('🔄 Generating Excel cache...');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Fetch all purchase orders with line items
        const purchaseOrders = await PurchaseOrder.find()
            .populate('lineItems')
            .sort({ dateOrdered: -1 });

        // Create workbook
        const workbook = XLSX.utils.book_new();

        // Prepare PO data
        const poData = purchaseOrders.map(po => ({
            'PO Number': po.poNumber || '',
            'Vendor': po.vendor || '',
            'PO Type': po.poType || '',
            'Status': po.status || '',
            'NS Status': po.nsStatus || '',
            'Priority': po.priority || '',
            'Location': po.location || '',
            'Tracking': po.tracking || '',
            'ETA': po.eta ? po.eta.toISOString().split('T')[0] : '',
            'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
            'Notes': po.notes || ''
        }));

        // Prepare Line Items data
        const lineItemData = [];
        purchaseOrders.forEach(po => {
            if (po.lineItems && po.lineItems.length > 0) {
                po.lineItems.forEach(item => {
                    lineItemData.push({
                        'PO Number': po.poNumber || '',
                        'Item Number': item.itemNumber || '',
                        'Variety': item.variety || '',
                        'Description': item.description || '',
                        'Location': item.location || '',
                        'Qty Ordered': item.qtyOrdered || 0,
                        'Qty Expected': item.qtyExpected || 0,
                        'Qty Received': item.qtyReceived || 0,
                        'Unit': item.unit || '',
                        'Status': item.status || '',
                        'Urgency': item.urgency || '',
                        'EAD': item.ead ? item.ead.toISOString().split('T')[0] : '',
                        'Item ETA': item.eta ? item.eta.toISOString().split('T')[0] : '',
                        'Notes': item.notes || ''
                    });
                });
            }
        });

        // Add worksheets
        const poSheet = XLSX.utils.json_to_sheet(poData);
        const itemSheet = XLSX.utils.json_to_sheet(lineItemData);

        XLSX.utils.book_append_sheet(workbook, poSheet, 'Purchase Orders');
        XLSX.utils.book_append_sheet(workbook, itemSheet, 'Line Items');

        // Write to cache file
        XLSX.writeFile(workbook, EXCEL_CACHE_FILE);

        const stats = fs.statSync(EXCEL_CACHE_FILE);
        console.log(`✅ Excel cache generated successfully (${Math.round(stats.size / 1024)} KB) at ${new Date().toLocaleString()}`);

    } catch (error) {
        console.error('❌ Error generating Excel cache:', error);
    }
}

// ==============================================================
// REPORT-SPECIFIC EXCEL CACHE GENERATORS
// ==============================================================

// Generate Unreceived Items Report
async function generateUnreceivedItemsReport() {
    try {
        console.log('🔄 Generating Unreceived Items report...');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Fetch POs with unreceived items
        const purchaseOrders = await PurchaseOrder.find()
            .populate('lineItems')
            .sort({ dateOrdered: -1 });

        const unreceivedData = [];

        purchaseOrders.forEach(po => {
            if (po.lineItems && po.lineItems.length > 0) {
                po.lineItems.forEach(item => {
                    const qtyExpected = item.qtyExpected || item.qtyOrdered || 0;
                    const qtyReceived = item.qtyReceived || 0;
                    const qtyRemaining = qtyExpected - qtyReceived;

                    // Only include items that have quantity remaining
                    if (qtyRemaining > 0) {
                        unreceivedData.push({
                            'PO Number': po.poNumber || '',
                            'Vendor': po.vendor || '',
                            'PO Type': po.poType || '',
                            'Item Number': item.itemNumber || '',
                            'Variety': item.variety || '',
                            'Description': item.description || '',
                            'Location': item.location || '',
                            'Qty Expected': qtyExpected,
                            'Qty Received': qtyReceived,
                            'Qty Remaining': qtyRemaining,
                            'Unit': item.unit || '',
                            'Item Status': item.status || '',
                            'Urgency': item.urgency || '',
                            'EAD': item.ead ? item.ead.toISOString().split('T')[0] : '',
                            'Item ETA': item.eta ? item.eta.toISOString().split('T')[0] : '',
                            'PO Status': po.status || '',
                            'PO ETA': po.eta ? po.eta.toISOString().split('T')[0] : '',
                            'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
                            'Tracking': po.tracking || '',
                            'Item Notes': item.notes || '',
                            'PO Notes': po.notes || ''
                        });
                    }
                });
            }
        });

        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.json_to_sheet(unreceivedData);
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Unreceived Items');
        XLSX.writeFile(workbook, UNRECEIVED_CACHE_FILE);

        const stats = fs.statSync(UNRECEIVED_CACHE_FILE);
        console.log(`✅ Unreceived Items report generated (${Math.round(stats.size / 1024)} KB, ${unreceivedData.length} items)`);
    } catch (error) {
        console.error('❌ Error generating Unreceived Items report:', error);
    }
}

// Generate Waiting for Approval Report
async function generateWaitingForApprovalReport() {
    try {
        console.log('🔄 Generating Waiting for Approval report...');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Fetch POs waiting for approval
        const purchaseOrders = await PurchaseOrder.find({
            status: { $in: ['Waiting for Approval', 'Pending', 'Pre-Purchase'] }
        })
            .populate('lineItems')
            .sort({ dateOrdered: -1 });

        const approvalData = [];

        purchaseOrders.forEach(po => {
            if (po.lineItems && po.lineItems.length > 0) {
                po.lineItems.forEach(item => {
                    approvalData.push({
                        'PO Number': po.poNumber || '',
                        'Vendor': po.vendor || '',
                        'PO Type': po.poType || '',
                        'PO Status': po.status || '',
                        'Priority': po.priority || '',
                        'Item Number': item.itemNumber || '',
                        'Variety': item.variety || '',
                        'Description': item.description || '',
                        'Location': item.location || '',
                        'Qty Ordered': item.qtyOrdered || 0,
                        'Unit': item.unit || '',
                        'Urgency': item.urgency || '',
                        'EAD': item.ead ? item.ead.toISOString().split('T')[0] : '',
                        'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
                        'Item Notes': item.notes || '',
                        'PO Notes': po.notes || ''
                    });
                });
            } else {
                // Include POs without line items
                approvalData.push({
                    'PO Number': po.poNumber || '',
                    'Vendor': po.vendor || '',
                    'PO Type': po.poType || '',
                    'PO Status': po.status || '',
                    'Priority': po.priority || '',
                    'Item Number': '',
                    'Variety': '',
                    'Description': '',
                    'Location': '',
                    'Qty Ordered': 0,
                    'Unit': '',
                    'Urgency': '',
                    'EAD': '',
                    'Date Ordered': po.dateOrdered ? po.dateOrdered.toISOString().split('T')[0] : '',
                    'Item Notes': '',
                    'PO Notes': po.notes || ''
                });
            }
        });

        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.json_to_sheet(approvalData);
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Waiting for Approval');
        XLSX.writeFile(workbook, WAITING_APPROVAL_CACHE_FILE);

        const stats = fs.statSync(WAITING_APPROVAL_CACHE_FILE);
        console.log(`✅ Waiting for Approval report generated (${Math.round(stats.size / 1024)} KB, ${approvalData.length} items)`);
    } catch (error) {
        console.error('❌ Error generating Waiting for Approval report:', error);
    }
}

// ==============================================================
// DYNAMIC AUTO-REPORT GENERATOR
// ==============================================================

// Generate a single auto-report based on its saved configuration
async function generateAutoReport(reportId) {
    try {
        const AutoReport = require('./models/AutoReport');
        const ReportConfig = require('./models/ReportConfig');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Load the auto-report and its configuration
        const autoReport = await AutoReport.findById(reportId).populate('reportConfigId');

        if (!autoReport) {
            console.error(`❌ Auto-report not found: ${reportId}`);
            return;
        }

        if (!autoReport.isActive) {
            console.log(`⏸️ Skipping inactive report: ${autoReport.name}`);
            return;
        }

        const config = autoReport.reportConfigId;
        if (!config) {
            console.error(`❌ Configuration not found for report: ${autoReport.name}`);
            autoReport.lastError = 'Configuration not found';
            await autoReport.save();
            return;
        }

        console.log(`🔄 Generating auto-report: ${autoReport.name}`);
        console.log(`   Report type: ${config.reportType}`);
        console.log(`   Config filters:`, {
            types: config.config.types?.length || 0,
            statuses: config.config.statuses?.length || 0,
            urgencies: config.config.urgencies?.length || 0,
            columns: config.config.columns?.length || 0
        });

        // Fetch data based on report type
        let data = [];
        const LineItem = require('./models/LineItem');

        if (config.reportType === 'unreceived-items') {
            // Query LineItem directly (like the working unreceived items page does)
            const unreceivedItems = await LineItem.find({ received: false })
                .populate('poId')
                .sort({ poNumber: 1 })
                .lean();

            console.log(`   Found ${unreceivedItems.length} unreceived line items from LineItem model`);

            // Debug first item to see what fields are available
            if (unreceivedItems.length > 0) {
                const firstItem = unreceivedItems[0];
                console.log('   📊 Sample LineItem fields:', {
                    quantityExpected: firstItem.quantityExpected,
                    quantityOrdered: firstItem.quantityOrdered,
                    quantityReceived: firstItem.quantityReceived,
                    quantityRemaining: firstItem.quantityRemaining,
                    allQuantityKeys: Object.keys(firstItem).filter(k => k.toLowerCase().includes('quant'))
                });
            }

            // Build unreceived items data (matching working code logic from routes/purchaseOrders.js)
            unreceivedItems.forEach(item => {
                // Skip if no PO or PO is hidden
                if (!item.poId || item.poId.isHidden === true) return;

                // Use quantityRemaining first (auto-calculated field), then fall back to manual calculation
                const quantity = item.quantityRemaining || item.quantityExpected || item.quantityOrdered || 0;

                // Debug first few items
                if (data.length < 3) {
                    console.log(`   Sample item: PO${item.poNumber}, quantity=${quantity}, quantityRemaining=${item.quantityRemaining}, expected=${item.quantityExpected}`);
                }

                if (quantity > 0) {
                    data.push({
                        poNumber: item.poNumber,
                        vendor: item.poId.vendor,
                        poType: item.poId.poType,
                        poStatus: item.poId.status,
                        priority: item.poId.priority,
                        itemNumber: item.sku,
                        variety: item.memo,
                        description: item.memo,
                        location: item.locationName,
                        quantity: quantity,
                        unit: item.unit,
                        status: item.itemStatus,
                        urgency: item.urgency,
                        ead: item.ead,
                        eta: item.eta,
                        dateOrdered: item.poId.date,
                        itemNotes: item.notes,
                        poNotes: item.poId.notes
                    });
                }
            });

            console.log(`   Built ${data.length} rows with unreceived > 0`);
        } else if (config.reportType === 'waiting-for-approval') {
            // Query LineItem directly for waiting for approval items
            const waitingItems = await LineItem.find({ received: false })
                .populate('poId')
                .sort({ poNumber: 1 })
                .lean();

            console.log(`   Found ${waitingItems.length} unreceived line items`);

            // Build waiting for approval data
            const approvalStatuses = ['Waiting for Approval', 'Waiting for approval', 'Pending', 'Pre-Purchase'];

            waitingItems.forEach(item => {
                // Skip if no PO or PO is hidden
                if (!item.poId || item.poId.isHidden === true) return;

                // Only include items with waiting for approval status
                if (!approvalStatuses.includes(item.poId.status)) return;

                // Debug first few items
                if (data.length < 3) {
                    console.log(`   Sample approval item: PO${item.poNumber}, status=${item.poId.status}`);
                }

                data.push({
                    poNumber: item.poNumber,
                    vendor: item.poId.vendor,
                    poType: item.poId.poType,
                    poStatus: item.poId.status,
                    priority: item.poId.priority,
                    itemNumber: item.sku,
                    variety: item.memo,
                    description: item.memo,
                    location: item.locationName,
                    quantity: item.quantityRemaining || item.quantityExpected || item.quantityOrdered || 0,
                    unit: item.unit,
                    urgency: item.urgency,
                    ead: item.ead,
                    dateOrdered: item.poId.date,
                    itemNotes: item.notes,
                    poNotes: item.poId.notes
                });
            });

            console.log(`   Built ${data.length} rows for waiting for approval`);
        }

        console.log(`   Data rows before filters: ${data.length}`);

        // Apply filters from configuration
        if (config.config.types && config.config.types.length > 0) {
            const checkedTypes = config.config.types.filter(t => t.checked).map(t => t.value);
            console.log(`   Type filters (${checkedTypes.length}):`, checkedTypes);
            if (checkedTypes.length > 0) {
                data = data.filter(row => checkedTypes.includes(row.poType));
                console.log(`   After type filter: ${data.length} rows`);
            }
        }

        if (config.config.statuses && config.config.statuses.length > 0) {
            const checkedStatuses = config.config.statuses.filter(s => s.checked).map(s => s.value);
            console.log(`   Status filters (${checkedStatuses.length}):`, checkedStatuses);
            if (checkedStatuses.length > 0) {
                data = data.filter(row => checkedStatuses.includes(row.status));
                console.log(`   After status filter: ${data.length} rows`);
            }
        }

        if (config.config.urgencies && config.config.urgencies.length > 0) {
            const checkedUrgencies = config.config.urgencies.filter(u => u.checked).map(u => u.value);
            console.log(`   Urgency filters (${checkedUrgencies.length}):`, checkedUrgencies);
            if (checkedUrgencies.length > 0) {
                data = data.filter(row => checkedUrgencies.includes(row.urgency));
                console.log(`   After urgency filter: ${data.length} rows`);
            }
        }

        console.log(`   Final data rows: ${data.length}`);

        // Determine which columns to include
        const checkedColumns = config.config.columns?.filter(col => col.checked).map(col => col.id) || [];

        // Build Excel data with selected columns
        const excelData = data.map(row => {
            const excelRow = {};

            const columnMap = {
                'poNumber': 'PO Number',
                'vendor': 'Vendor',
                'poType': 'PO Type',
                'poStatus': 'PO Status',
                'priority': 'Priority',
                'itemNumber': 'Item Number',
                'variety': 'Variety',
                'description': 'Description',
                'location': 'Location',
                'qtyOrdered': 'Qty Ordered',
                'qtyExpected': 'Qty Expected',
                'qtyReceived': 'Qty Received',
                'unreceived': 'Unreceived',
                'unit': 'Unit',
                'status': 'Item Status',
                'urgency': 'Urgency',
                'ead': 'EAD',
                'eta': 'ETA',
                'dateOrdered': 'Date Ordered',
                'itemNotes': 'Item Notes',
                'poNotes': 'PO Notes'
            };

            // If no columns specified, include all
            const columnsToInclude = checkedColumns.length > 0 ? checkedColumns : Object.keys(columnMap);

            columnsToInclude.forEach(colId => {
                const colName = columnMap[colId] || colId;
                let value = row[colId];

                // Format dates
                if (value instanceof Date) {
                    value = value.toISOString().split('T')[0];
                } else if (value === undefined || value === null) {
                    value = '';
                }

                excelRow[colName] = value;
            });

            return excelRow;
        });

        // Generate Excel file
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.json_to_sheet(excelData);
        XLSX.utils.book_append_sheet(workbook, worksheet, autoReport.name.substring(0, 31)); // Sheet name max 31 chars

        const cacheFilePath = path.join(EXCEL_CACHE_DIR, autoReport.cacheFileName);
        XLSX.writeFile(workbook, cacheFilePath);

        // Update auto-report metadata
        autoReport.lastGenerated = new Date();
        autoReport.lastError = null;
        await autoReport.save();

        const stats = fs.statSync(cacheFilePath);
        console.log(`✅ Auto-report generated: ${autoReport.name} (${Math.round(stats.size / 1024)} KB, ${excelData.length} rows)`);

    } catch (error) {
        console.error(`❌ Error generating auto-report ${reportId}:`, error);

        try {
            const AutoReport = require('./models/AutoReport');
            const report = await AutoReport.findById(reportId);
            if (report) {
                report.lastError = error.message;
                await report.save();
            }
        } catch (saveError) {
            console.error('Error saving error state:', saveError);
        }
    }
}

// Generate all active auto-reports
async function generateAllAutoReports() {
    try {
        const AutoReport = require('./models/AutoReport');
        const activeReports = await AutoReport.find({ isActive: true });

        console.log(`🔄 Generating ${activeReports.length} active auto-reports...`);

        for (const report of activeReports) {
            await generateAutoReport(report._id);
        }

        console.log(`✅ Completed generating all auto-reports`);
    } catch (error) {
        console.error('❌ Error generating auto-reports:', error);
    }
}

// Generate all reports on startup
generateExcelCache();
generateUnreceivedItemsReport();
generateWaitingForApprovalReport();
generateAllAutoReports();

// Schedule automatic generation every hour
cron.schedule('0 * * * *', () => {
    console.log('⏰ Scheduled report generation triggered');
    generateExcelCache();
    generateUnreceivedItemsReport();
    generateWaitingForApprovalReport();
    generateAllAutoReports();
});

// Schedule daily statistics generation at midnight every day
cron.schedule('0 0 * * *', async () => {
    console.log('📊 Auto-generating daily statistics at midnight...');
    try {
        const DailyStatistics = require('./models/DailyStatistics');
        const PurchaseOrder = require('./models/PurchaseOrder');

        // Generate yesterday's stats (the day that just ended)
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(0, 0, 0, 0);

        const today = new Date(yesterday);
        today.setDate(today.getDate() + 1);

        // Check if stats already exist
        const existingStats = await DailyStatistics.findOne({
            periodType: 'daily',
            periodStart: yesterday,
            periodEnd: today
        });

        if (!existingStats) {
            // Trigger generation by making internal call
            // Use 127.0.0.1 which works in all environments
            const host = process.env.RENDER ? `https://${process.env.RENDER_EXTERNAL_HOSTNAME}` : `http://127.0.0.1:${PORT}`;
            const fetch = require('node-fetch');

            const response = await fetch(`${host}/statistics/generate-stats`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    force: true,
                    periodType: 'daily',
                    referenceDate: yesterday.toISOString()
                })
            });

            const result = await response.json();
            if (result.success) {
                console.log('✅ Daily statistics auto-generated for', yesterday.toDateString());
            } else {
                console.error('❌ Failed to generate statistics:', result.error);
            }
        } else {
            console.log('ℹ️ Statistics already exist for', yesterday.toDateString());
        }
    } catch (error) {
        console.error('❌ Error in automatic daily statistics generation:', error.message);
    }
});

// Global error handler - add right before app.listen
app.use((err, req, res, next) => {
    console.error('🚨🚨🚨 GLOBAL ERROR HANDLER CAUGHT:', err.message);
    console.error('🚨 Request URL:', req.url);
    console.error('🚨 Request Method:', req.method);
    console.error('🚨 Stack:', err.stack);
    res.status(500).render('error', {
        message: err.message || 'An unexpected error occurred',
        error: err
    });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`📊 Excel auto-generation scheduled (every hour at :00)`);
});