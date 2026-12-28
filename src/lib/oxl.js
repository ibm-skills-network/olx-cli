const fs = require("fs");
const path = require("path");
const tar = require("tar");
const xml = require("@ibm-skills-network/xml-js");
const glob = require("glob");
const mime = require("mime-types");
const crypto = require("crypto");
const cheerio = require("cheerio");

const CWD = "/tmp/oxl";

// When the LMS shows a learner the certificate of an instructor-paced course. Open edX
// Verawood knows three values: early_no_info (Studio: "Immediately upon passing"), end and
// end_with_date. Older releases also had early_with_info, which showed the certificate as
// soon as the learner passed. Verawood still imports that value, but its LMS reads it as
// end: an instructor-paced course carrying it shows the certificate only after the course
// end date, and never if the course has none. A course with no value, or with
// early_with_info, is written as early_no_info: the old behaviour under its current name.
const CERTIFICATES_SHOWN_ON_PASSING = "early_no_info";

function certificatesDisplayBehavior(current) {
  if (!current || current === "early_with_info") {
    return CERTIFICATES_SHOWN_ON_PASSING;
  }
  return current;
}

class OXL {
  /**
   *
   * @param {string} path - Path to the OXL tar.gz file
   */
  constructor(archivePath) {
    this.path = archivePath;
    const buf = crypto.randomBytes(256);
    this.cwd = path.join(
      CWD,
      buf.toString("hex").slice(0, 12),
      path.basename(this.path)
    );
    this.extracedContentRoot = path.join(this.cwd, "course");
    fs.mkdirSync(this.cwd, { recursive: true });
    tar.extractSync({
      file: this.path,
      cwd: this.cwd,
    });
    this._parseCourseInfo();
  }

  /**
   * Get all vertical
   */
  get verticals() {
    const verticalDir = path.join(this.extracedContentRoot, "vertical");
    const verticalXmlPathList = glob.sync(`${verticalDir}/**.xml`);
    const verticalList = verticalXmlPathList.map((each) => {
      const rawContent = fs.readFileSync(each);
      return xml.xml2js(rawContent);
    });
    return verticalList;
  }

  get htmls() {
    const htmlDir = path.join(this.extracedContentRoot, "html");
    const htmlPathList = glob.sync(`${htmlDir}/**.html`);
    const htmlList = htmlPathList.map((each) => {
      const content = fs.readFileSync(each, "utf8");
      return content;
    });
    return htmlList;
  }

  /**
   * Get all Labs mapped to their tool types
   */
  get labs() {
    const tool_keys = ["sn_labs_tool", "tool"];
    const url_keys = [
      "sn_asset_library_instructions_url",
      "sn_asset_library_notebook_url",
      "url",
      "instruction_url",
    ];
    const path_keys = ["sn_labs_filepath", "path"];
    const verticalList = this.verticals;
    const htmlList = this.htmls;
    let labs = [];

    function findLtiLabs(elements) {
      elements.forEach((e) => {
        if (e.name == "lti_consumer" && e.attributes.custom_parameters) {
          let parsedValues = {};
          JSON.parse(e.attributes.custom_parameters).forEach((item) => {
            // Split the item into key and value using "=" as the separator
            const index_of_equal = item.indexOf("=");
            const key = item.slice(0, index_of_equal);
            const value = item.slice(index_of_equal + 1);

            // Add the parsed value to the object
            parsedValues[key] = value;
          });
          let labObj = {
            url:
              parsedValues[
                url_keys.find((key) => Object.keys(parsedValues).includes(key))
              ] || "",
            tool_type:
              parsedValues[
                tool_keys.find((key) => Object.keys(parsedValues).includes(key))
              ] || "",
            path:
              parsedValues[
                path_keys.find((key) => Object.keys(parsedValues).includes(key))
              ] || "",
          };
          if (parsedValues["next"]) {
            if (labObj.url === "") {
              let index_of_url = parsedValues["next"].indexOf(
                "md_instructions_url="
              );
              if (index_of_url !== -1) {
                labObj.url = parsedValues["next"].substring(
                  index_of_url + "md_instructions_url=".length
                );
              }
            }
            if (labObj.tool_type === "") {
              let tool_match = parsedValues["next"].match(/tools\/([^\/?]+)/);
              if (tool_match) {
                labObj.tool_type = tool_match[1];
              }
            }
          }
          let index_of_url = labObj.url.indexOf("md_instructions_url=");
          if (index_of_url !== -1) {
            labObj.url = labObj.url.substring(
              index_of_url + "md_instructions_url=".length
            );
          }
          if (labObj.url !== "" && labObj.tool_type !== "") {
            labs.push(labObj);
          }
        }
        if (e.elements) findLtiLabs(e.elements);
      });
    }
    function findInstructionalLabs(documents) {
      const iframeUrls = [];
      documents.forEach((doc) => {
        const $ = cheerio.load(doc);

        $("iframe").each((i, iframe) => {
          const src = $(iframe).attr("src");
          iframeUrls.push(src);
        });
      });
      iframeUrls.forEach((url) => {
        labs.push({
          url: url,
          tool_type: "instructional-lab",
        });
      });
    }
    findLtiLabs(verticalList);
    findInstructionalLabs(htmlList);
    return labs;
  }

  /**
   * Rename the course
   *
   * To rename a course, things below need to be changed
   * - `course/${url_name}.xml` display_name attribute
   * - `policies/${url_name}/policy.json` display_name attribute
   *
   * @param {string} value - New name of the course
   */
  set name(value) {
    const courseCourseUrlNameXmlPath = path.join(
      this.extracedContentRoot,
      "course",
      `${this.courseXml.url_name}.xml`
    );
    const courseCourseUrlNameXmlRawContent = fs.readFileSync(
      courseCourseUrlNameXmlPath
    );
    const courseCourseUrlNameXml = xml.xml2js(courseCourseUrlNameXmlRawContent);
    courseCourseUrlNameXml.elements[0].attributes.display_name = value;
    fs.writeFileSync(
      courseCourseUrlNameXmlPath,
      xml.js2xml(courseCourseUrlNameXml)
    );

    const policyJsonPath = path.join(
      this.extracedContentRoot,
      "policies",
      this.courseXml.url_name,
      "policy.json"
    );
    const policyJsonRawContent = fs.readFileSync(policyJsonPath);
    const policyJson = JSON.parse(policyJsonRawContent);
    policyJson[`course/${this.courseXml.url_name}`].display_name = value;
    fs.writeFileSync(policyJsonPath, JSON.stringify(policyJson, null, 4));
  }

  set minPassingGrade(value) {
    if (value < 0 || value > 100) {
      throw new Error("minPassingGrade must be an integer between 0 and 100");
    }

    const filePath = path.join(
      this.extracedContentRoot,
      "policies",
      this.courseXml.url_name,
      "grading_policy.json"
    );

    const gradingPolicyJson = JSON.parse(fs.readFileSync(filePath));
    gradingPolicyJson["GRADE_CUTOFFS"]["Pass"] = parseFloat(`0.${value}`);
    fs.writeFileSync(filePath, JSON.stringify(gradingPolicyJson, null, 4));
  }

  /**
   * Set `min_count` on one or more GRADER entries in grading_policy.json.
   * https://docs.openedx.org/en/latest/educators/olx/policies/grading.html
   *
   * @param {Array<{value: string|number, grader?: string|number}>} entries -
   *   Each entry sets `min_count` (`value`, a non-negative integer) on the
   *   GRADER at the 0-based index `grader` (defaults to 0).
   */
  setMinCount(entries) {
    const filePath = path.join(
      this.extracedContentRoot,
      "policies",
      this.courseXml.url_name,
      "grading_policy.json"
    );

    const gradingPolicyJson = JSON.parse(fs.readFileSync(filePath));
    if (
      !Array.isArray(gradingPolicyJson.GRADER) ||
      gradingPolicyJson.GRADER.length === 0
    ) {
      throw new Error("grading_policy.json has no GRADER entries to update");
    }

    entries.forEach(({ value, grader }) => {
      const count = Number(value);
      if (!Number.isInteger(count) || count < 0) {
        throw new Error("graderMinCount value must be a non-negative integer");
      }

      const index = grader === undefined ? 0 : Number(grader);
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= gradingPolicyJson.GRADER.length
      ) {
        throw new Error(
          `graderMinCount grader index "${grader}" is out of range (0-${
            gradingPolicyJson.GRADER.length - 1
          })`
        );
      }

      gradingPolicyJson.GRADER[index].min_count = count;
    });

    fs.writeFileSync(filePath, JSON.stringify(gradingPolicyJson, null, 4));
  }

  set overview(value) {
    const overviewHtmlPath = path.join(
      this.extracedContentRoot,
      "about",
      "overview.html"
    );
    fs.writeFileSync(overviewHtmlPath, value);
  }

  set shortDescription(value) {
    const shortDescriptionHtmlPath = path.join(
      this.extracedContentRoot,
      "about",
      "short_description.html"
    );
    fs.writeFileSync(shortDescriptionHtmlPath, value);
  }

  enableLti() {
    const policyJson = this._readPolicyJson();
    const policyXml = this._readPolicyXml();

    if (
      !policyJson[
        `course/${this.courseXml.url_name}`
      ].advanced_modules.includes("lti_consumer")
    ) {
      policyJson[`course/${this.courseXml.url_name}`].advanced_modules.push(
        "lti_consumer"
      );
    }
    if (
      !policyXml.elements[0].attributes.advanced_modules.includes(
        "lti_consumer"
      )
    ) {
      policyXml.elements[0].attributes.advanced_modules.push("lti_consumer");
    }

    this._writePolicyJson(policyJson);
    this._writePolicyXml(policyXml);
  }

  toggleCertificate(status) {
    const policyJson = this._readPolicyJson();
    const policyXml = this._readPolicyXml();

    const courseKey = `course/${this.courseXml.url_name}`;
    const coursePolicy = policyJson[courseKey];

    if (!coursePolicy) {
      throw new Error(`Course ${courseKey} not found in policy.json`);
    }

    if (!coursePolicy.certificates) {
      coursePolicy.certificates = { certificates: [] };
    }

    const certs = coursePolicy.certificates.certificates;

    const new_cert = {
      course_title: coursePolicy.display_name || "",
      description: "Course completion certificate",
      editing: false,
      id: Date.now(),
      is_active: status,
      name: "Certificate of Completion",
      signatories: [],
      version: 1,
    };

    if (!Array.isArray(certs) || certs.length === 0) {
      coursePolicy.certificates.certificates = [new_cert];
    } else {
      coursePolicy.certificates.certificates = certs.map((cert) => ({
        ...cert,
        is_active: status,
      }));
    }

    coursePolicy.certificates_display_behavior = certificatesDisplayBehavior(
      coursePolicy.certificates_display_behavior
    );
    coursePolicy.cert_html_view_enabled = status;

    const xmlCourse = policyXml?.elements?.[0];
    if (xmlCourse && xmlCourse.attributes) {
      const attrs = xmlCourse.attributes;
      attrs.cert_html_view_enabled = `${status}`;

      attrs.certificates_display_behavior = certificatesDisplayBehavior(
        attrs.certificates_display_behavior
      );

      let xmlCerts = [];
      try {
        xmlCerts = attrs.certificates
          ? JSON.parse(attrs.certificates.replace(/&quot;/g, '"'))
              .certificates || []
          : [];
      } catch {
        xmlCerts = [];
      }

      if (!Array.isArray(xmlCerts) || xmlCerts.length === 0) {
        xmlCerts = [new_cert];
      } else {
        xmlCerts = xmlCerts.map((cert) => ({
          ...cert,
          is_active: status,
        }));
      }

      const certObj = { certificates: xmlCerts };
      attrs.certificates = JSON.stringify(certObj).replace(/"/g, "&quot;");
    }

    this._writePolicyJson(policyJson);
    this._writePolicyXml(policyXml);
  }

  addSignatoryToCertificate(signatories) {
    const policyJson = this._readPolicyJson();
    const policyXml = this._readPolicyXml();
    const courseKey = `course/${this.courseXml.url_name}`;
    const coursePolicy = policyJson[courseKey];

    if (
      !coursePolicy.certificates ||
      !Array.isArray(coursePolicy.certificates.certificates) ||
      coursePolicy.certificates.certificates.length === 0
    ) {
      return;
    }

    const newSignatories = signatories.map(
      ({ name, title, organization, signature }) => {
        let signaturePath = "";
        if (signature) {
          const assetName = this.addStaticAsset(signature);
          signaturePath = `/asset-v1:${this.organization}+${this.code}+${this.run}+type@asset+block@${assetName}`;
        }

        return {
          certificate: null,
          id: Date.now() + Math.floor(Math.random() * 1000),
          name,
          organization: organization || "",
          signature_image_path: signaturePath,
          title: title || "",
        };
      }
    );

    coursePolicy.certificates.certificates.forEach((cert) => {
      cert.signatories = newSignatories;
    });

    const xmlCourse = policyXml?.elements?.[0];
    if (xmlCourse?.attributes?.certificates) {
      try {
        const certObj = JSON.parse(
          xmlCourse.attributes.certificates.replace(/&quot;/g, '"')
        );

        certObj.certificates.forEach((cert) => {
          cert.signatories = newSignatories;
        });

        xmlCourse.attributes.certificates = JSON.stringify(certObj).replace(
          /"/g,
          "&quot;"
        );
      } catch (err) {
        throw new Error(`Failed to parse certificates XML: ${err}`);
      }
    }

    this._writePolicyJson(policyJson);
    this._writePolicyXml(policyXml);
  }

  setStartDate(startDate) {
    const policyJson = this._readPolicyJson();
    const policyXml = this._readPolicyXml();

    policyJson[`course/${this.courseXml.url_name}`].start = startDate;
    policyXml.elements[0].attributes.start = startDate;

    this._writePolicyJson(policyJson);
    this._writePolicyXml(policyXml);
  }

  addStaticAsset(file) {
    if (!fs.existsSync(this.staticDirPath)) {
      fs.mkdirSync(this.staticDirPath, { recursive: true });
    }
    // save static asset into `static/` dir
    const filename = path.posix.basename(file);
    const normalized_filename = filename.replace(/[^a-zA-Z0-9-_.]/g, "_");
    fs.copyFileSync(file, path.join(this.staticDirPath, normalized_filename));

    // create a new entry in asset policy file
    const static_asset_filename = `asset-v1:${this.organization}+${this.code}+${this.run}+type@asset+block@${normalized_filename}`;
    const assetPolicy = this._readAssetPolicyJson();
    assetPolicy[normalized_filename] = {
      contentType: mime.lookup(normalized_filename),
      displayname: filename,
      filename: static_asset_filename,
      import_path: null,
      locked: false,
    };
    this._writeAssetPolicyJson(assetPolicy);
    return normalized_filename;
  }

  set courseCard(imagePath) {
    // save image
    const assetName = this.addStaticAsset(imagePath);
    // modify `course_image` attribute in `policies/<url_name>/policy.json` and point to the added image
    const policyJson = this._readPolicyJson();
    policyJson[`course/${this.courseXml.url_name}`]["course_image"] = assetName;
    this._writePolicyJson(policyJson);
  }

  set ltiPassport(value) {
    const policyJson = this._readPolicyJson();
    const policyXml = this._readPolicyXml();

    policyJson[`course/${this.courseXml.url_name}`].lti_passports = [
      `sn_lti:${value}`,
    ];
    policyXml.elements[0].attributes.lti_passports = [`sn_lti:${value}`];

    this._writePolicyJson(policyJson);
    this._writePolicyXml(policyXml);
  }

  /**
   * Persist the change
   */
  save(dest = null) {
    if (dest) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
    }
    tar.createSync(
      {
        gzip: true,
        file: dest || this.path,
        cwd: this.cwd,
      },
      ["course"]
    );
  }

  /**
   *
   */
  cleanup() {
    fs.rmSync(this.cwd, { recursive: true, force: true });
  }

  _parseCourseInfo() {
    const courseXmlFileRawContent = fs.readFileSync(
      path.join(this.extracedContentRoot, "course.xml")
    );
    const courseXmlFile = xml.xml2js(courseXmlFileRawContent);
    this.courseXml = courseXmlFile.elements[0].attributes;
  }

  _readPolicyXml() {
    const policyXmlRawContent = fs.readFileSync(this.policyXmlPath);
    return xml.xml2js(policyXmlRawContent);
  }

  _readPolicyJson() {
    const policyJsonRawContent = fs.readFileSync(this.policyJsonPath);
    return JSON.parse(policyJsonRawContent);
  }

  _writePolicyXml(content, raw = false) {
    if (raw) {
      fs.writeFileSync(this.policyXmlPath, content);
    } else {
      fs.writeFileSync(this.policyXmlPath, xml.js2xml(content));
    }
  }

  _writePolicyJson(content) {
    fs.writeFileSync(this.policyJsonPath, JSON.stringify(content, null, 4));
  }

  _readAssetPolicyJson() {
    const assetPolicyJsonRawContent = fs.readFileSync(this.assetPolicyJsonPath);
    return JSON.parse(assetPolicyJsonRawContent);
  }

  _writeAssetPolicyJson(content) {
    fs.writeFileSync(
      this.assetPolicyJsonPath,
      JSON.stringify(content, null, 4)
    );
  }

  get staticDirPath() {
    return path.join(this.extracedContentRoot, "static");
  }

  get policyXmlPath() {
    return path.join(
      this.extracedContentRoot,
      "course",
      `${this.courseXml.url_name}.xml`
    );
  }

  get policyJsonPath() {
    return path.join(
      this.extracedContentRoot,
      "policies",
      this.courseXml.url_name,
      "policy.json"
    );
  }

  get assetPolicyJsonPath() {
    return path.join(this.extracedContentRoot, "policies", "assets.json");
  }

  get organization() {
    return this.courseXml.org;
  }

  get code() {
    return this.courseXml.course;
  }

  get run() {
    return this.courseXml.url_name;
  }
}

module.exports = {
  OXL,
};
