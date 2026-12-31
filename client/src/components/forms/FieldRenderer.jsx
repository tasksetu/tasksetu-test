import { useEffect, useState, useRef, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Star, Info, ChevronDown, RotateCcw, Upload, Check } from "lucide-react";
import SignatureCanvas from "react-signature-canvas";
import { GoogleMap, Marker, useLoadScript } from "@react-google-maps/api";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";

export function FieldRenderer({
  field,
  value,
  onChange, 
  formData = {},
  errors = [],
}) {
  const signatureCanvasRef = useRef(null);
  const [lookupResults, setLookupResults] = useState([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [isMultiSelectOpen, setIsMultiSelectOpen] = useState(false);

  // Check if field is visible based on visibility_condition
  const isVisible = evaluateConditions(field.visibility_condition, formData);

  // Check if field is enabled based on enable_condition
  const isEnabled = evaluateConditions(field.enable_condition, formData);

  const handleChange = useCallback(
    (newValue) => {
      onChange(field.field_code || field.id, newValue);
    },
    [onChange, field.field_code, field.id],
  );

  if (!isVisible) return null;

  const isFieldRequired = field.isRequired === true || field.required === true;

  const commonProps = {
    disabled: field.read_only || !isEnabled,
    required: isFieldRequired,
  };

  // Render field label with tooltip
  const renderLabel = () => {
    if (field.type === "title" || field.type === "label") return null;

    return (
      <Label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 mb-1.5 leading-snug">
        <span>{field.label}</span>
        {isFieldRequired && (
          <span className="text-rose-500 font-semibold" aria-hidden="true">
            *
          </span>
        )}
        {field.tooltip && (
          <div className="group relative inline-flex items-center">
            <Info className="h-3.5 w-3.5 text-slate-400 hover:text-blue-600 cursor-help transition-colors" />
            <div className="hidden group-hover:block absolute z-20 w-64 p-2.5 bg-slate-900 text-white text-xs rounded-sm shadow-lg -top-2 left-6 leading-relaxed">
              {field.tooltip}
            </div>
          </div>
        )}
      </Label>
    );
  };

  // Render help text
  const renderHelpText = () => {
    if (!field.help_text && errors.length === 0) return null;

    return (
      <div className="mt-1.5 space-y-0.5">
        {field.help_text && (
          <p className="text-xs text-slate-500 leading-relaxed">
            {field.help_text}
          </p>
        )}
        {errors.length > 0 && (
          <p className="text-xs font-medium text-rose-600">{errors.join(", ")}</p>
        )}
      </div>
    );
  };

  // Render field input based on type
  const renderInput = () => {
    // Add error styling to className
    const hasError = errors && errors.length > 0;
    const baseControlClass =
      "border-slate-300 bg-white rounded-sm text-slate-800 placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-500/20 focus-visible:ring-offset-0 transition-colors";
    const errorClass = hasError
      ? "border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20"
      : "";

    switch (field.type) {
      // Text Inputs
      case "text":
      case "email":
      case "url":
        return (
          <Input
            {...commonProps}
            type={
              field.type === "email"
                ? "email"
                : field.type === "url"
                  ? "url"
                  : "text"
            }
            placeholder={field.placeholder}
            value={value || field.default_value || ""}
            onChange={(e) => handleChange(e.target.value)}
            maxLength={field.validation?.maxLength}
            pattern={field.validation?.regex}
            className={`${baseControlClass} ${field.css_class || ""} ${errorClass}`}
          />
        );

      case "phone":
        return (
          <Input
            {...commonProps}
            type="tel"
            placeholder={field.placeholder || "+91 9876543210"}
            value={value || field.default_value || ""}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9+\-()\s]/g, "");
              handleChange(cleaned);
            }}
            maxLength={field.validation?.maxLength || 15}
            className={`${baseControlClass} ${field.css_class || ""} ${errorClass}`}
          />
        );

      case "textarea":
        return (
          <div className="relative">
            <Textarea
              {...commonProps}
              placeholder={field.placeholder}
              value={value || field.default_value || ""}
              onChange={(e) => handleChange(e.target.value)}
              maxLength={field.validation?.maxLength}
              rows={3}
              className={`min-h-[88px] resize-y ${baseControlClass} ${field.css_class || ""} ${errorClass}`}
            />
            {field.meta?.show_character_count &&
              field.validation?.maxLength && (
                <div className="text-xs text-slate-500 text-right mt-1">
                  {(value || "").length} / {field.validation.maxLength}
                </div>
              )}
          </div>
        );

      case "rich_text":
        return (
          <div className="rounded-sm overflow-hidden border border-slate-300 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20 bg-white">
            <ReactQuill
              theme="snow"
              value={value || field.default_value || ""}
              onChange={handleChange}
              readOnly={field.read_only || !isEnabled}
              placeholder={field.placeholder}
              modules={{
                toolbar:
                  field.meta?.allow_formatting !== false
                    ? [
                        ["bold", "italic", "underline"],
                        ["link"],
                        [{ list: "ordered" }, { list: "bullet" }],
                        ["clean"],
                      ]
                    : false,
              }}
            />
          </div>
        );

      // Numbers
      case "number":
        return (
          <Input
            {...commonProps}
            type="number"
            placeholder={field.placeholder}
            value={value || field.default_value || ""}
            onChange={(e) => handleChange(parseInt(e.target.value) || 0)}
            min={field.validation?.min}
            max={field.validation?.max}
            step={field.validation?.step || 1}
            className={`${baseControlClass} ${field.css_class || ""} ${errorClass}`}
          />
        );

      case "decimal":
        return (
          <Input
            {...commonProps}
            type="number"
            placeholder={field.placeholder}
            value={value || field.default_value || ""}
            onChange={(e) => handleChange(parseFloat(e.target.value) || 0)}
            min={field.validation?.min}
            max={field.validation?.max}
            step={field.validation?.step || 0.01}
            className={`${baseControlClass} ${field.css_class || ""} ${errorClass}`}
          />
        );

      // Selections
      case "dropdown":
        return (
          <Select
            value={value || field.default_value || ""}
            onValueChange={handleChange}
            disabled={commonProps.disabled}
          >
            <SelectTrigger
              className={`h-9 border-slate-300 bg-white rounded-sm text-slate-800 data-[placeholder]:text-slate-400 hover:border-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:ring-offset-0 transition-colors ${hasError ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20" : ""} ${field.css_class || ""}`}
            >
              <SelectValue
                placeholder={field.placeholder || "Select an option"}
              />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 shadow-lg rounded-sm">
              {field.options?.map((option, index) => (
                <SelectItem
                  key={index}
                  value={option.value || option}
                  className="cursor-pointer focus:bg-blue-50 focus:text-blue-900"
                >
                  {option.label || option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "multiselect":
        const selectedValues = value || [];

        return (
          <div className="relative">
            <div
              onClick={() =>
                !commonProps.disabled &&
                setIsMultiSelectOpen(!isMultiSelectOpen)
              }
              className={`flex items-center justify-between gap-2 border rounded-sm px-3 py-1.5 min-h-[36px] bg-white cursor-pointer transition-colors ${
                commonProps.disabled
                  ? "bg-slate-50 cursor-not-allowed opacity-70"
                  : isMultiSelectOpen
                    ? "border-blue-600 ring-2 ring-blue-500/20"
                    : hasError
                      ? "border-rose-500"
                      : "border-slate-300 hover:border-slate-400"
              }`}
            >
              <div className="flex flex-wrap gap-1.5 flex-1">
                {selectedValues.length > 0 ? (
                  selectedValues.map((val, idx) => {
                    const option = field.options?.find(
                      (opt) => (opt.value || opt) === val,
                    );
                    const label = option?.label || option || val;
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-medium px-2 py-0.5 rounded-sm"
                      >
                        {label}
                        {!commonProps.disabled && (
                          <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleChange(
                                selectedValues.filter((v) => v !== val),
                              );
                            }}
                            className="hover:text-blue-900 hover:bg-blue-100 font-bold h-4 w-4 p-0 rounded-sm"
                          >
                            ×
                          </Button>
                        )}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-slate-400 text-sm">
                    {field.placeholder || "Select multiple options"}
                  </span>
                )}
              </div>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                  isMultiSelectOpen ? "rotate-180 text-blue-600" : ""
                }`}
              />
            </div>
            {!commonProps.disabled && isMultiSelectOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setIsMultiSelectOpen(false)}
                ></div>
                <div className="absolute z-20 w-full mt-1.5 bg-white border border-slate-200 rounded-sm shadow-lg max-h-60 overflow-auto py-1">
                  {field.options?.map((option, index) => {
                    const optionValue = option.value || option;
                    const optionLabel = option.label || option;
                    const isSelected = selectedValues.includes(optionValue);

                    return (
                      <div
                        key={index}
                        onClick={(e) => {
                          e.stopPropagation();
                          const newValues = isSelected
                            ? selectedValues.filter((v) => v !== optionValue)
                            : [...selectedValues, optionValue];
                          handleChange(newValues);
                        }}
                        className={`px-3 py-2 cursor-pointer hover:bg-slate-50 flex items-center gap-2.5 transition-colors ${
                          isSelected ? "bg-blue-50/70 text-blue-900" : "text-slate-700"
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? "bg-blue-600 border-blue-600 text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </span>
                        <span className="text-sm">{optionLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        );

      case "radio":
        return (
          <RadioGroup
            value={value || field.default_value || ""}
            onValueChange={handleChange}
            disabled={commonProps.disabled}
            className="space-y-2 pt-0.5"
          >
            {field.options?.map((option, index) => {
              const optionValue = option.value || option;
              const optionLabel = option.label || option;
              const isSelected = (value || field.default_value || "") === optionValue;

              return (
                <label
                  key={index}
                  htmlFor={`${field.field_code}_${index}`}
                  className={`flex items-center space-x-2.5 px-3 py-2 rounded-sm border text-sm cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-blue-50/60 border-blue-200 text-slate-900"
                      : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <RadioGroupItem
                    value={optionValue}
                    id={`${field.field_code}_${index}`}
                  />
                  <span className="font-normal select-none">{optionLabel}</span>
                </label>
              );
            })}
          </RadioGroup>
        );

      case "checkbox":
        return (
          <div className="space-y-2 pt-0.5">
            {field.options?.map((option, index) => {
              const optionValue = option.value || option;
              const optionLabel = option.label || option;
              const selectedValues = value || [];
              const isChecked = selectedValues.includes(optionValue);

              return (
                <label
                  key={index}
                  htmlFor={`${field.field_code}_${index}`}
                  className={`flex items-center space-x-2.5 px-3 py-2 rounded-sm border text-sm cursor-pointer transition-colors ${
                    isChecked
                      ? "bg-blue-50/60 border-blue-200 text-slate-900"
                      : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <Checkbox
                    id={`${field.field_code}_${index}`}
                    checked={isChecked}
                    disabled={commonProps.disabled}
                    onCheckedChange={(checked) => {
                      const currentValues = value || [];
                      const newValues = checked
                        ? [...currentValues, optionValue]
                        : currentValues.filter((v) => v !== optionValue);
                      handleChange(newValues);
                    }}
                  />
                  <span className="cursor-pointer select-none font-normal">
                    {optionLabel}
                  </span>
                </label>
              );
            })}
          </div>
        );

      // Date/Time
      case "date":
        return (
          <Input
            {...commonProps}
            type="date"
            value={value || field.default_value || ""}
            onChange={(e) => handleChange(e.target.value)}
            min={field.validation?.min}
            max={field.validation?.max}
            className={`${baseControlClass} ${field.css_class || ""} ${errorClass}`}
          />
        );

      case "datetime":
        return (
          <Input
            {...commonProps}
            type="datetime-local"
            value={value || field.default_value || ""}
            onChange={(e) => handleChange(e.target.value)}
            className={`${baseControlClass} ${field.css_class || ""} ${errorClass}`}
          />
        );

      // Files
      case "file_upload":
        return (
          <div className="space-y-2">
            <div
              className={`relative border border-dashed rounded-sm p-3 bg-slate-50/60 hover:bg-blue-50/30 hover:border-blue-400 transition-colors ${
                hasError ? "border-rose-400" : "border-slate-300"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-sm bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                  <Upload className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <Input
                    {...commonProps}
                    type="file"
                    accept={
                      field.meta?.allowed_mime_types?.join(",") ||
                      field.meta?.fileTypes?.join(",") ||
                      "*"
                    }
                    multiple={field.meta?.maxFiles > 1}
                    onChange={async (e) => {
                      const files = e.target.files;
                      if (!files || files.length === 0) {
                        handleChange(null);
                        return;
                      }

                      // Convert files to base64 for JSON submission
                      const filePromises = Array.from(files).map((file) => {
                        return new Promise((resolve, reject) => {
                          const reader = new FileReader();
                          reader.onload = () => {
                            resolve({
                              name: file.name,
                              type: file.type,
                              size: file.size,
                              data: reader.result, // base64 string
                            });
                          };
                          reader.onerror = reject;
                          reader.readAsDataURL(file);
                        });
                      });

                      try {
                        const fileData = await Promise.all(filePromises);
                        handleChange(
                          field.meta?.maxFiles > 1 ? fileData : fileData[0],
                        );
                      } catch (err) {
                        console.error("Error reading files:", err);
                      }
                    }}
                    className={`border-0 bg-transparent p-0 h-auto file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border-0 file:text-xs file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-700 file:cursor-pointer cursor-pointer shadow-none focus-visible:ring-0 ${field.css_class || ""}`}
                  />
                </div>
              </div>
            </div>
            {value && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5 shrink-0" />
                {Array.isArray(value)
                  ? `${value.length} file(s) selected: ${value.map((f) => f.name).join(", ")}`
                  : `File selected: ${value.name}`}
              </div>
            )}
            {field.meta?.maxSizeMB && (
              <p className="text-xs text-slate-500">
                Max file size: {field.meta.maxSizeMB} MB
              </p>
            )}
          </div>
        );

      case "signature":
        return (
          <div
            className={`border rounded-sm overflow-hidden bg-white ${
              hasError ? "border-rose-500" : "border-slate-300"
            }`}
          >
            <div className="relative bg-white">
              {!value && (
                <div className="pointer-events-none absolute inset-x-6 bottom-5 border-b border-dashed border-slate-200 flex justify-center">
                  <span className="bg-white px-2 text-[11px] text-slate-400 -mb-2">
                    Sign above
                  </span>
                </div>
              )}
              <SignatureCanvas
                penColor="#0f172a"
                canvasProps={{
                  width: 560,
                  height: 150,
                  className: "w-full h-[150px] block cursor-crosshair",
                }}
                onEnd={() => {
                  if (signatureCanvasRef.current) {
                    const signatureData = signatureCanvasRef.current.toDataURL();
                    handleChange(signatureData);
                  }
                }}
                ref={signatureCanvasRef}
              />
            </div>
            <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-t border-slate-200">
              <span className="text-xs text-slate-500">
                Draw your signature in the pad above
              </span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  signatureCanvasRef.current?.clear();
                  handleChange("");
                }}
                className="h-7 px-2.5 text-xs text-slate-600 hover:text-slate-900 bg-white border-slate-300 rounded-sm"
                type="button"
              >
                <RotateCcw className="h-3 w-3 mr-1" />
                Clear
              </Button>
            </div>
          </div>
        );

      // Special
      case "rating":
        const scale = field.meta?.rating_scale || 5;

        return (
          <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-slate-200 bg-slate-50/60">
            {[...Array(scale)].map((_, index) => {
              const ratingValue = index + 1;
              return (
                <Button
                  key={index}
                  variant="ghost"
                  size="icon"
                  type="button"
                  onClick={() =>
                    !commonProps.disabled && handleChange(ratingValue)
                  }
                  disabled={commonProps.disabled}
                  className={`p-1 h-8 w-8 transition-transform hover:scale-110 hover:bg-transparent ${
                    ratingValue <= (value || 0)
                      ? "text-amber-400"
                      : "text-slate-300"
                  }`}
                >
                  <Star className="h-5 w-5 fill-current" />
                </Button>
              );
            })}
            {value ? (
              <span className="ml-2 text-xs font-semibold text-slate-600 bg-white px-2 py-0.5 rounded-sm border border-slate-200">
                {value}/{scale}
              </span>
            ) : null}
          </div>
        );

      case "toggle":
        return (
          <div className="flex items-center space-x-3 py-1">
            <Switch
              checked={value || field.default_value || false}
              onCheckedChange={handleChange}
              disabled={commonProps.disabled}
            />
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-sm ${
                value
                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                  : "bg-slate-100 text-slate-600 border border-slate-200"
              }`}
            >
              {value ? "On" : "Off"}
            </span>
          </div>
        );

      case "location_picker":
        return (
          <LocationPicker
            field={field}
            value={value}
            onChange={handleChange}
            disabled={commonProps.disabled}
          />
        );

      case "lookup":
        return (
          <LookupField
            field={field}
            value={value}
            onChange={handleChange}
            disabled={commonProps.disabled}
          />
        );

      // Display Only
      case "title":
        return (
          <div
            className={`pt-2 pb-2 border-b border-slate-200 flex items-center gap-2 ${field.css_class || ""}`}
          >
            <span className="w-1 h-5 rounded-sm bg-blue-600 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900">
              {field.label}
            </h3>
          </div>
        );

      case "label":
        return (
          <div
            className={`text-sm text-slate-600 bg-slate-50/80 border border-slate-200/80 rounded-sm px-3.5 py-2.5 ${field.css_class || ""}`}
          >
            <p className="font-medium text-slate-700">{field.label}</p>
            {field.description && (
              <p className="text-xs text-slate-500 mt-1">{field.description}</p>
            )}
          </div>
        );

      case "qr_code":
        return (
          <div className="p-4 border border-dashed border-slate-300 rounded-sm bg-slate-50 text-center text-slate-500">
            <p className="text-sm font-medium">QR Code Scanner (Coming Soon)</p>
            <p className="text-xs mt-1">
              This feature will be available in a future update
            </p>
          </div>
        );

      default:
        return (
          <div className="text-red-500 text-sm">
            Unsupported field type: {field.type}
          </div>
        );
    }
  };

  const colSpan = Number(field.column_span) || 1;
  const colSpanClass =
    field.type === "title"
      ? "col-span-full"
      : colSpan >= 3
        ? "md:col-span-2 lg:col-span-3"
        : colSpan === 2
          ? "md:col-span-2"
          : "";

  return (
    <div className={`${colSpanClass} ${field.css_class || ""}`}>
      {renderLabel()}
      {renderInput()}
      {renderHelpText()}
    </div>
  );
}

// Location Picker Component
function LocationPicker({ field, value, onChange, disabled }) {
  const [userLocation, setUserLocation] = useState({
    lat: 51.505,
    lng: -0.09,
  });

  useEffect(() => {
    if (field.meta?.enable_current_location && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          const newLocation = { lat: latitude, lng: longitude };
          setUserLocation(newLocation);
          if (!value) {
            onChange(newLocation);
          }
        },
        (error) => {
          console.error("Error fetching location:", error);
        },
      );
    }
  }, []);

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  });

  if (!isLoaded)
    return <p className="text-sm text-slate-500">Loading map...</p>;

  return (
    <div className="border border-slate-300 rounded-sm overflow-hidden">
      <div className="w-full h-64">
        <GoogleMap
          center={value || userLocation}
          zoom={13}
          mapContainerStyle={{ width: "100%", height: "100%" }}
          onClick={(e) => {
            if (!disabled) {
              const latLng = e.latLng.toJSON();
              onChange(latLng);
            }
          }}
        >
          <Marker
            position={value || userLocation}
            draggable={!disabled}
            onDragEnd={(e) => {
              const latLng = e.latLng.toJSON();
              onChange(latLng);
            }}
          />
        </GoogleMap>
      </div>
      {field.meta?.enable_address_search && (
        <div className="p-2 bg-slate-50 border-t">
          <Input
            type="text"
            placeholder="Search for address..."
            className="text-sm"
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}

// Lookup Field Component
function LookupField({ field, value, onChange, disabled }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (term) => {
    if (!term || !field.meta?.lookup_endpoint) return;

    setLoading(true);
    try {
      const response = await fetch(`${field.meta.lookup_endpoint}?q=${term}`);
      const data = await response.json();
      setResults(data);
    } catch (error) {
      console.error("Lookup search error:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Input
        type="text"
        placeholder={field.placeholder || "Search..."}
        value={searchTerm}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          handleSearch(e.target.value);
        }}
        disabled={disabled}
      />
      {loading && <p className="text-xs text-slate-500">Searching...</p>}
      {results.length > 0 && (
        <div className="border border-slate-200 rounded-sm max-h-48 overflow-y-auto">
          {results.map((result, index) => (
            <Button
              key={index}
              variant="ghost"
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm h-auto justify-start"
              onClick={() => {
                onChange(result[field.meta.lookup_value_field] || result);
                setSearchTerm(
                  result[field.meta.lookup_display_field] || result,
                );
                setResults([]);
              }}
            >
              {result[field.meta.lookup_display_field] ||
                JSON.stringify(result)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

// Evaluate conditional logic
function evaluateConditions(conditions, formData) {
  if (!conditions || conditions.length === 0) return true;

  const results = conditions.map((condition) => {
    const fieldValue = formData[condition.field_code];

    switch (condition.operator) {
      case "==":
        return fieldValue == condition.value;
      case "!=":
        return fieldValue != condition.value;
      case ">":
        return parseFloat(fieldValue) > parseFloat(condition.value);
      case "<":
        return parseFloat(fieldValue) < parseFloat(condition.value);
      case ">=":
        return parseFloat(fieldValue) >= parseFloat(condition.value);
      case "<=":
        return parseFloat(fieldValue) <= parseFloat(condition.value);
      case "contains":
        return String(fieldValue).includes(condition.value);
      case "not_contains":
        return !String(fieldValue).includes(condition.value);
      case "is_empty":
        return !fieldValue || fieldValue === "";
      case "is_not_empty":
        return fieldValue && fieldValue !== "";
      case "in":
        return (
          Array.isArray(condition.value) && condition.value.includes(fieldValue)
        );
      case "not_in":
        return (
          Array.isArray(condition.value) &&
          !condition.value.includes(fieldValue)
        );
      default:
        return true;
    }
  });

  // Check logic type (default to AND)
  const logicType = conditions[0]?.logic || "AND";
  return logicType === "OR" ? results.some((r) => r) : results.every((r) => r);
}
