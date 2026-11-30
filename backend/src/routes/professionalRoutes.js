
const express = require("express");

const {
    getProfessionals,
    getProfessionalById
} = require("../controllers/professionalController");

const {
    getProfessionalReviews
} = require("../controllers/reviewController");
const router = express.Router();

// Search and filter professionals
router.get("/", getProfessionals);

// View an individual professional profile
router.get("/:id", getProfessionalById);
router.get("/:id/reviews", getProfessionalReviews);
module.exports = router;
