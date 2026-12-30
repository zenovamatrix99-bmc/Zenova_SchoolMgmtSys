"use strict";

const locationService = require("./location.service");

function getStates(req, res, next) {
  try {
    return res.status(200).json({
      success: true,
      message: "States fetched successfully",
      data: { states: locationService.getStates() },
    });
  } catch (error) {
    return next(error);
  }
}

function getCities(req, res, next) {
  try {
    return res.status(200).json({
      success: true,
      message: "Cities fetched successfully",
      data: { cities: locationService.getCities(req.query.stateId) },
    });
  } catch (error) {
    return next(error);
  }
}

async function getLocalities(req, res, next) {
  try {
    const localities = await locationService.getLocalities(req.query.cityId);
    return res.status(200).json({
      success: true,
      message: "Town and locality options fetched successfully",
      data: { localities },
    });
  } catch (error) {
    return next(error);
  }
}

async function getPincodes(req, res, next) {
  try {
    const pincodes = await locationService.getPincodes(req.query.localityId);
    return res.status(200).json({
      success: true,
      message: "PIN codes fetched successfully",
      data: { pincodes },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getStates, getCities, getLocalities, getPincodes };
