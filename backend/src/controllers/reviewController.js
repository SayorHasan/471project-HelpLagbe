const Review = require("../models/Review");
const Professional = require("../models/Professional");

// Retrieve reviews of a professional
const getProfessionalReviews = async (req, res) => {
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

        const reviews = await Review.find({
            professionalId: req.params.id
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            message: "Reviews retrieved successfully",
            count: reviews.length,
            reviews
        });

    } catch (error) {
        if (error.name === "CastError") {
            return res.status(400).json({
                message: "Invalid professional ID"
            });
        }

        return res.status(500).json({
            message: "Failed to retrieve reviews"
        });
    }
};

module.exports = {
    getProfessionalReviews
};