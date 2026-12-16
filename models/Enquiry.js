const mongoose = require("mongoose");

const EnquiryScheme = new mongoose.Schema({
    name:{
        type : String,
        required : true
    },
    email:{
        type : String,
        required : true
    },
    phone : {
        type : String,
        required : true
    },

    message : {
        type : String,
        required : true
    },

    createdAt : {
        type : Date,
        default : Date.now
    }
});

const Enquiry = mongoose.model("Enquiry",EnquiryScheme);

module.exports = Enquiry;