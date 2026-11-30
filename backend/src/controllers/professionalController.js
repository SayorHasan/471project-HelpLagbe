
const Professional = require("../models/Professional");

// Search and filter approved professionals
const getProfessionals = async (req, res) => {
    try {
        const {
            category,
            location,
            minRating,
            minExperience,
            availability
        } = req.query;

        const filter = {
            isApproved: true
        };

        if (category) {
            filter.serviceCategories = category;
        }

        if (location) {
            filter.location = location;
        }

        if (minRating !== undefined) {
            const rating = Number(minRating);

            if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
                return res.status(400).json({
                    message: "Invalid rating"
                });
            }

            filter.rating = { $gte: rating };
        }

        if (minExperience !== undefined) {
            const experience = Number(minExperience);

            if (!Number.isFinite(experience) || experience < 0) {
                return res.status(400).json({
                    message: "Invalid experience"
                });
            }

            filter.experience = { $gte: experience };
        }

        if (availability !== undefined) {
            if (availability !== "true" && availability !== "false") {
                return res.status(400).json({
                    message: "Invalid availability"
                });
            }

            filter.isAvailable = availability === "true";
        }

        const professionals = await Professional.find(filter)
            .sort({ rating: -1 });

        return res.status(200).json({
            message: "Professionals retrieved successfully",
            count: professionals.length,
            professionals
        });

    } catch (error) {
        return res.status(500).json({
            message: "Failed to retrieve professionals"
        });
    }
};

// View an individual professional profile
const getProfessionalById = async (req, res) => {
    try {
        const professional = await Professional.findOne({
            _id: req.params.id,
            isApproved: true
        });

        if (!professional) {
            return res.status(404).json({
                message: "Professional not found"
            });
        }

        return res.status(200).json({
            professional
        });

    } catch (error) {
        if (error.name === "CastError") {
            return res.status(400).json({
                message: "Invalid professional ID"
            });
        }

        return res.status(500).json({
            message: "Failed to retrieve professional"
        });
    }
};

module.exports = {
    getProfessionals,
    getProfessionalById
};
