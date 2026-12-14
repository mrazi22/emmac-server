const User = require('../model/user_model');
const PasswordUtil = require('../../../utils/password_util');
const { signToken, isAdmin } = require('../../../middleware/auth');
const { v1: uuidv1 } = require('uuid');

const fail = (res, code, message) => res.status(code).json({ status: false, success: false, message });

const publicUser = (user) => {
    const { password, ...rest } = user;
    return rest;
};

const isString = (v) => typeof v === 'string' && v.trim().length > 0;

class UserController {

    /** POST /users  (admin only) */
    static async registerUser(req, res) {
        try {
            const { username, first, last, email, phone, password, role, permissions } = req.body;

            if (!isString(username) || !isString(email) || !isString(password)) {
                return fail(res, 400, "Missing required fields");
            }
            const pwError = PasswordUtil.validate(password);
            if (pwError) return fail(res, 400, pwError);

            if (await User.findByUsername(username)) {
                return fail(res, 409, "User with this username already exists");
            }
            if (await User.findByEmail(email)) {
                return fail(res, 409, "User with this email already exists");
            }

            const newUser = await User.create({
                id: uuidv1(),
                username,
                first,
                last,
                email,
                phone,
                active: true,
                password: await PasswordUtil.hash(password),
                role: role || 'user',
                permissions: permissions || {},
            });

            res.status(201).json({
                status: true,
                message: "User registered successfully",
                data: publicUser(newUser),
            });
        } catch (error) {
            console.error("Error in registerUser:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** POST /users/login  (public, rate limited) */
    static async loginUser(req, res) {
        try {
            const { identifier, password } = req.body;

            if (!isString(identifier) || !isString(password)) {
                return fail(res, 400, 'Credential (email/username) and password are required');
            }

            const user =
                (await User.findByEmail(identifier)) ||
                (await User.findByUsername(identifier));

            // Always run a hash comparison so timing doesn't reveal whether the account exists.
            const stored = user && PasswordUtil.isHashed(user.password) ? user.password : null;
            const ok = await PasswordUtil.verify(password, stored);

            if (!user || !ok) return fail(res, 401, "Invalid credentials");
            if (user.active === false) return fail(res, 403, "This account has been deactivated");

            res.status(200).json({
                status: true,
                success: true,
                message: "Login successful",
                data: publicUser(user),
                token: signToken(user),
            });
        } catch (error) {
            console.error("Error in loginUser:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** GET /users/me */
    static async me(req, res) {
        res.status(200).json({ status: true, data: req.user });
    }

    /** GET /users/profile/:id  (self or admin) */
    static async getUserProfile(req, res) {
        try {
            const { id } = req.params;
            if (id !== req.user.id && !isAdmin(req.user)) return fail(res, 403, "Not allowed");

            const user = await User.findById(id);
            if (!user) return fail(res, 404, "User not found");

            res.status(200).json({ status: true, data: publicUser(user) });
        } catch (error) {
            console.error("Error in getUserProfile:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** GET /users/profile/email/:email  (admin only) */
    static async getUserByEmail(req, res) {
        try {
            const user = await User.findByEmail(req.params.email);
            if (!user) return fail(res, 404, "User not found");
            res.status(200).json({ status: true, data: publicUser(user) });
        } catch (error) {
            console.error("Error in getUserByEmail:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** PUT /users/:id  (self: limited fields; admin: all fields) */
    static async updateProfile(req, res) {
        try {
            const { id } = req.params;
            const admin = isAdmin(req.user);
            if (id !== req.user.id && !admin) return fail(res, 403, "Not allowed");

            const currentUser = await User.findById(id);
            if (!currentUser) return fail(res, 404, 'User not found');

            const { username, first, last, email, phone, password, active, role, permissions } = req.body;

            // Only admins may change identity, role, permissions or active state.
            if (!admin && [username, email, active, role, permissions].some((v) => v !== undefined)) {
                return fail(res, 403, "Only an admin can change username, email, role, permissions or status");
            }

            if (username && username !== currentUser.username && (await User.findByUsername(username))) {
                return fail(res, 409, 'Username already taken. Please try a different username.');
            }
            if (email && email !== currentUser.email && (await User.findByEmail(email))) {
                return fail(res, 409, 'Email already registered. Please try a different email address.');
            }

            // An admin must not lock themselves out or demote themselves by accident.
            if (id === req.user.id && admin) {
                if (active === false) return fail(res, 400, "You cannot deactivate your own account");
                if (role !== undefined && String(role).toLowerCase() !== 'admin') {
                    return fail(res, 400, "You cannot remove your own admin role");
                }
            }

            const updatedData = {
                first: first ?? currentUser.first,
                last: last ?? currentUser.last,
                phone: phone ?? currentUser.phone,
                active: active !== undefined ? !!active : currentUser.active,
                role: role ?? currentUser.role,
                permissions: permissions ?? currentUser.permissions,
                username: username || currentUser.username,
                email: email || currentUser.email,
                password: currentUser.password,
            };

            if (password) {
                const pwError = PasswordUtil.validate(password);
                if (pwError) return fail(res, 400, pwError);
                updatedData.password = await PasswordUtil.hash(password);
            }

            await User.update(id, updatedData);
            res.status(200).json({
                status: true,
                message: "Profile updated",
                data: publicUser(updatedData),
            });
        } catch (error) {
            console.error("Error in updateProfile:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** DELETE /users/:id  (admin only) */
    static async deleteAccount(req, res) {
        try {
            const { id } = req.params;
            if (id === req.user.id) return fail(res, 400, "You cannot delete your own account");

            const result = await User.delete(id);
            if (result.rowCount === 0) return fail(res, 404, "User not found");

            res.status(200).json({ status: true, message: "Account deleted successfully" });
        } catch (error) {
            console.error("Error in deleteAccount:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** GET /users */
    static async getAllUsers(req, res) {
        try {
            const users = await User.getAll();
            res.status(200).json({ status: true, data: users.map(publicUser) });
        } catch (error) {
            console.error("Error in getAllUsers:", error);
            fail(res, 500, "Internal Server Error");
        }
    }

    /** GET /users/search */
    static async searchUsers(req, res) {
        try {
            const { query, field } = req.query;
            if (!isString(query)) return fail(res, 400, "Search query is required");

            const users = field
                ? await User.searchByField(String(field), query)
                : await User.searchAll(query);

            res.status(200).json({ status: true, data: users.map(publicUser) });
        } catch (error) {
            if (error.message === 'Invalid search field') return fail(res, 400, error.message);
            console.error("Error in searchUsers:", error);
            fail(res, 500, "Internal Server Error");
        }
    }
}

module.exports = UserController;
